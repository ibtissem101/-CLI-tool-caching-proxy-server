/**
 * Main proxy server implementation
 */

const express = require("express");
const axios = require("axios");
const Config = require("./config");
const Logger = require("./utils/logger");
const MemoryCache = require("./cache/memory");
const RedisCache = require("./cache/redis");

class ProxyServer {
  constructor(config) {
    this.config = config;
    this.app = express();
    this.logger = new Logger(config.get("logLevel"));
    this.cache = null;
    this.server = null;

    this.setupMiddleware();
    this.setupRoutes();
    this.initializeCache();
  }

  /**
   * Initialize cache based on configuration
   */
  async initializeCache() {
    const cacheType = this.config.get("cacheType");
    const cacheTTL = this.config.get("cacheTTL");
    const maxCacheSize = this.config.get("maxCacheSize");

    try {
      if (cacheType === "redis") {
        const redisUrl = this.config.get("redisUrl");
        this.cache = new RedisCache(redisUrl, cacheTTL);
        await this.cache.connect();
        this.logger.info("Redis cache initialized", { redisUrl });
      } else {
        this.cache = new MemoryCache(maxCacheSize, cacheTTL);
        this.cache.startPeriodicCleanup();
        this.logger.info("Memory cache initialized", {
          maxCacheSize,
          cacheTTL,
        });
      }
    } catch (error) {
      this.logger.error("Failed to initialize cache", { error: error.message });
      throw error;
    }
  }

  /**
   * Setup Express middleware
   */
  setupMiddleware() {
    // Enable trust proxy for correct IP addresses
    this.app.set("trust proxy", true);

    // Body parsing middleware
    this.app.use(express.json({ limit: "10mb" }));
    this.app.use(express.urlencoded({ extended: true, limit: "10mb" }));

    // CORS middleware
    if (this.config.get("corsEnabled")) {
      this.app.use((req, res, next) => {
        res.header("Access-Control-Allow-Origin", "*");
        res.header(
          "Access-Control-Allow-Methods",
          "GET, POST, PUT, DELETE, OPTIONS, HEAD, PATCH"
        );
        res.header(
          "Access-Control-Allow-Headers",
          "Origin, X-Requested-With, Content-Type, Accept, Authorization"
        );

        if (req.method === "OPTIONS") {
          res.status(200).end();
          return;
        }

        next();
      });
    }

    // Request logging middleware
    this.app.use((req, res, next) => {
      req.startTime = Date.now();
      next();
    });
  }

  /**
   * Setup proxy routes
   */
  setupRoutes() {
    // Health check endpoint
    this.app.get("/health", (req, res) => {
      res.json({
        status: "OK",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        cache: this.config.get("cacheType"),
        targetUrl: this.config.get("targetUrl"),
      });
    });

    // Cache stats endpoint
    this.app.get("/cache/stats", async (req, res) => {
      try {
        const stats = await this.getCacheStats();
        res.json(stats);
      } catch (error) {
        this.logger.error("Failed to get cache stats", {
          error: error.message,
        });
        res.status(500).json({ error: "Failed to get cache stats" });
      }
    });

    // Clear cache endpoint
    this.app.delete("/cache", async (req, res) => {
      try {
        if (this.cache.clear) {
          const cleared = await this.cache.clear();
          this.logger.info("Cache cleared", { itemsCleared: cleared });
          res.json({
            message: "Cache cleared successfully",
            itemsCleared: cleared,
          });
        } else {
          this.cache.clear();
          this.logger.info("Memory cache cleared");
          res.json({ message: "Memory cache cleared successfully" });
        }
      } catch (error) {
        this.logger.error("Failed to clear cache", { error: error.message });
        res.status(500).json({ error: "Failed to clear cache" });
      }
    });

    // Main proxy handler - catch all routes
    this.app.use("*", async (req, res) => {
      await this.handleProxyRequest(req, res);
    });
  }

  /**
   * Handle proxy request
   */
  async handleProxyRequest(req, res) {
    const startTime = Date.now();
    let cacheHit = false;

    try {
      // Generate cache key
      const cacheKey = this.cache.generateKey(req);
      this.logger.debug(`Generated cache key: ${cacheKey}`, {
        method: req.method,
        url: req.originalUrl || req.url,
      });

      // Try to get from cache first
      let cachedResponse = null;
      try {
        cachedResponse = await this.cache.get(cacheKey);
        this.logger.debug(`Cache lookup result:`, {
          cacheKey,
          found: !!cachedResponse,
          isCacheable: this.isCacheable(req),
        });
      } catch (error) {
        this.logger.warn("Cache GET error", {
          error: error.message,
          key: cacheKey,
        });
      }

      if (cachedResponse && this.isCacheable(req)) {
        // Serve from cache
        cacheHit = true;

        // Set original headers first
        if (cachedResponse.headers) {
          Object.keys(cachedResponse.headers).forEach((key) => {
            if (!this.shouldSkipHeader(key)) {
              res.set(key, cachedResponse.headers[key]);
            }
          });
        }

        // Set cache headers if enabled (after original headers to ensure they're not overwritten)
        if (this.config.get("cacheHeaders")) {
          res.set("X-Cache", "HIT");
          res.set("X-Cache-Key", cacheKey);
          res.set("X-Cache-Date", cachedResponse.cachedAt || new Date().toISOString());
          if (cachedResponse.cachedAt) {
            const cacheAge = Math.floor((Date.now() - new Date(cachedResponse.cachedAt).getTime()) / 1000);
            res.set("X-Cache-Age", cacheAge.toString());
          }
        }

        const responseTime = Date.now() - startTime;
        this.logger.logRequest(req, cachedResponse.status, responseTime, true);
        this.logger.logCache("get", cacheKey, true, { responseTime });

        res.status(cachedResponse.status).send(cachedResponse.data);
        return;
      }

      // Forward request to target server
      const targetUrl = this.config.get("targetUrl");
      const forwardUrl = `${targetUrl}${req.originalUrl || req.url}`;

      const axiosConfig = {
        method: req.method,
        url: forwardUrl,
        headers: this.getForwardHeaders(req),
        timeout: this.config.get("requestTimeout"),
        validateStatus: () => true, // Don't throw on any status code
      };

      // Add body for non-GET requests
      if (req.method !== "GET" && req.body) {
        axiosConfig.data = req.body;
      }

      // Add query parameters
      if (Object.keys(req.query).length > 0) {
        axiosConfig.params = req.query;
      }

      this.logger.debug("Forwarding request", {
        method: req.method,
        url: forwardUrl,
        headers: axiosConfig.headers,
      });

      const response = await axios(axiosConfig);

      // Set response headers
      Object.keys(response.headers).forEach((key) => {
        // Skip headers that shouldn't be forwarded
        if (!this.shouldSkipHeader(key)) {
          res.set(key, response.headers[key]);
        }
      });

      // Set cache headers if enabled
      if (this.config.get("cacheHeaders")) {
        res.set("X-Cache", "MISS");
        res.set("X-Cache-Key", cacheKey);
        res.set("X-Cache-Date", new Date().toISOString());
      }

      const responseTime = Date.now() - startTime;
      this.logger.logRequest(req, response.status, responseTime, false);

      // Cache successful responses
      if (this.shouldCache(req, response)) {
        const cacheData = {
          status: response.status,
          headers: response.headers,
          data: response.data,
          cachedAt: new Date().toISOString(),
        };

        try {
          await this.cache.set(
            cacheKey,
            cacheData,
            this.getCacheTTL(req, response)
          );
          this.logger.debug("Cache SET successful", {
            cacheKey: cacheKey.substring(0, 12) + "...",
            status: response.status,
            ttl: this.getCacheTTL(req, response),
            size: JSON.stringify(cacheData).length,
          });
          this.logger.logCache("set", cacheKey, true, {
            status: response.status,
            size: JSON.stringify(cacheData).length,
          });
        } catch (error) {
          this.logger.warn("Cache SET error", {
            error: error.message,
            key: cacheKey,
          });
        }
      } else {
        this.logger.debug("Response not cached", {
          shouldCache: this.shouldCache(req, response),
          isCacheable: this.isCacheable(req),
          method: req.method,
          status: response.status,
        });
      }

      res.status(response.status).send(response.data);
    } catch (error) {
      const responseTime = Date.now() - startTime;
      let status = 500;
      let message = "Internal Server Error";

      if (error.code === "ECONNREFUSED" || error.code === "ENOTFOUND") {
        status = 502;
        message = "Bad Gateway - Target server unavailable";
      } else if (error.code === "ETIMEDOUT") {
        status = 504;
        message = "Gateway Timeout";
      }

      this.logger.error("Proxy request failed", {
        error: error.message,
        method: req.method,
        url: req.originalUrl || req.url,
        responseTime,
      });

      this.logger.logRequest(req, status, responseTime, cacheHit);

      res.status(status).json({
        error: message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get headers to forward to target server
   */
  getForwardHeaders(req) {
    const headers = { ...req.headers };

    // Remove hop-by-hop headers
    const hopByHopHeaders = [
      "connection",
      "keep-alive",
      "proxy-authenticate",
      "proxy-authorization",
      "te",
      "trailers",
      "transfer-encoding",
      "upgrade",
      "host",
    ];

    hopByHopHeaders.forEach((header) => {
      delete headers[header];
    });

    // Add forwarded headers
    headers["x-forwarded-for"] = req.ip;
    headers["x-forwarded-proto"] = req.protocol;
    headers["x-forwarded-host"] = req.get("host");

    return headers;
  }

  /**
   * Check if header should be skipped when forwarding response
   */
  shouldSkipHeader(headerName) {
    const skipHeaders = [
      "connection",
      "keep-alive",
      "proxy-authenticate",
      "proxy-authorization",
      "te",
      "trailers",
      "transfer-encoding",
      "upgrade",
      "x-cache", // Skip any existing X-Cache headers from origin
      "x-cache-key",
      "x-cache-date",
      "x-cache-age",
    ];

    return skipHeaders.includes(headerName.toLowerCase());
  }

  /**
   * Check if request is cacheable
   */
  isCacheable(req) {
    // Only cache GET requests by default
    if (req.method !== "GET") {
      return false;
    }

    // Don't cache requests with authorization headers (unless configured otherwise)
    if (req.headers.authorization) {
      return false;
    }

    return true;
  }

  /**
   * Check if response should be cached
   */
  shouldCache(req, response) {
    // Only cache if request is cacheable
    if (!this.isCacheable(req)) {
      return false;
    }

    // Only cache successful responses
    if (response.status < 200 || response.status >= 300) {
      return false;
    }

    // Don't cache responses with cache-control: no-cache or no-store
    const cacheControl = response.headers["cache-control"];
    if (cacheControl) {
      if (
        cacheControl.includes("no-cache") ||
        cacheControl.includes("no-store")
      ) {
        return false;
      }
    }

    return true;
  }

  /**
   * Get cache TTL for response
   */
  getCacheTTL(req, response) {
    // Check for cache-control max-age
    const cacheControl = response.headers["cache-control"];
    if (cacheControl) {
      const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
      if (maxAgeMatch) {
        return parseInt(maxAgeMatch[1], 10);
      }
    }

    // Use default TTL
    return this.config.get("cacheTTL");
  }

  /**
   * Get cache statistics
   */
  async getCacheStats() {
    if (this.cache.getStats) {
      return await this.cache.getStats();
    } else {
      return this.cache.getStats();
    }
  }

  /**
   * Start the proxy server
   */
  async start() {
    const port = this.config.get("port");
    const targetUrl = this.config.get("targetUrl");
    const cacheType = this.config.get("cacheType");

    return new Promise((resolve, reject) => {
      this.server = this.app.listen(port, (err) => {
        if (err) {
          reject(err);
          return;
        }

        this.logger.logServerStart(port, targetUrl, cacheType);
        resolve();
      });

      // Handle graceful shutdown (exit process when called from CLI)
      process.on("SIGTERM", () => this.shutdown(true));
      process.on("SIGINT", () => this.shutdown(true));
    });
  }

  /**
   * Stop the proxy server
   * @param {boolean} exitProcess - Whether to exit the process (default: false for testing)
   */
  async shutdown(exitProcess = false) {
    this.logger.logServerShutdown();

    if (this.server) {
      this.server.close();
    }

    // Clean up cache
    if (this.cache) {
      if (this.cache.stopPeriodicCleanup) {
        this.cache.stopPeriodicCleanup();
      }
      if (this.cache.disconnect) {
        await this.cache.disconnect();
      }
    }

    if (exitProcess) {
      process.exit(0);
    }
  }
}

module.exports = ProxyServer;
