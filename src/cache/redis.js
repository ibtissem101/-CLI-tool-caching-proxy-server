/**
 * Redis cache implementation
 */

const redis = require("redis");
const crypto = require("crypto");

class RedisCache {
  constructor(redisUrl = "redis://localhost:6379", defaultTTL = 3600) {
    this.client = null;
    this.redisUrl = redisUrl;
    this.defaultTTL = defaultTTL; // in seconds
    this.connected = false;
    this.keyPrefix = "cache:";
  }

  /**
   * Connect to Redis
   */
  async connect() {
    try {
      this.client = redis.createClient({
        url: this.redisUrl,
        retry_strategy: (options) => {
          if (options.error && options.error.code === "ECONNREFUSED") {
            return new Error("Redis server is not available");
          }
          if (options.total_retry_time > 1000 * 60 * 60) {
            return new Error("Redis retry time exhausted");
          }
          if (options.attempt > 10) {
            return new Error("Redis connection attempts exceeded");
          }
          return Math.min(options.attempt * 100, 3000);
        },
      });

      this.client.on("error", (err) => {
        // Only log Redis errors in development/production, not during tests
        if (process.env.NODE_ENV !== "test") {
          console.error("Redis Client Error:", err);
        }
        this.connected = false;
      });

      this.client.on("connect", () => {
        if (process.env.NODE_ENV !== "test") {
          console.log("Connected to Redis");
        }
        this.connected = true;
      });

      this.client.on("disconnect", () => {
        if (process.env.NODE_ENV !== "test") {
          console.log("Disconnected from Redis");
        }
        this.connected = false;
      });

      await this.client.connect();
      this.connected = true;
    } catch (error) {
      console.error("Failed to connect to Redis:", error);
      throw error;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect() {
    if (this.client && this.connected) {
      await this.client.disconnect();
      this.connected = false;
    }
  }

  /**
   * Generate cache key from request
   * @param {Object} req - Express request object
   * @returns {string} Cache key
   */
  generateKey(req) {
    const url = req.originalUrl || req.url;
    const method = req.method;
    const query = JSON.stringify(req.query);
    const body = req.method !== "GET" ? JSON.stringify(req.body) : "";

    // Include relevant headers that might affect the response
    const relevantHeaders = {};
    const headerKeys = [
      "authorization",
      "accept",
      "accept-language",
      "content-type",
    ];
    headerKeys.forEach((key) => {
      if (req.headers[key]) {
        relevantHeaders[key] = req.headers[key];
      }
    });

    const keyString = `${method}:${url}:${query}:${body}:${JSON.stringify(
      relevantHeaders
    )}`;
    const hash = crypto.createHash("sha256").update(keyString).digest("hex");
    return `${this.keyPrefix}${hash}`;
  }

  /**
   * Set a value in the cache
   * @param {string} key - Cache key
   * @param {*} value - Value to cache
   * @param {number} ttl - Time to live in seconds (optional)
   */
  async set(key, value, ttl = null) {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const cacheKey = key.startsWith(this.keyPrefix)
        ? key
        : `${this.keyPrefix}${key}`;
      const serializedValue = JSON.stringify({
        value: value,
        createdAt: Date.now(),
      });

      const expiration = ttl || this.defaultTTL;
      await this.client.setEx(cacheKey, expiration, serializedValue);
    } catch (error) {
      console.error("Redis SET error:", error);
      throw error;
    }
  }

  /**
   * Get a value from the cache
   * @param {string} key - Cache key
   * @returns {*} Cached value or null if not found
   */
  async get(key) {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const cacheKey = key.startsWith(this.keyPrefix)
        ? key
        : `${this.keyPrefix}${key}`;
      const result = await this.client.get(cacheKey);

      if (!result) {
        return null;
      }

      const parsed = JSON.parse(result);
      return parsed.value;
    } catch (error) {
      console.error("Redis GET error:", error);
      return null;
    }
  }

  /**
   * Delete a value from the cache
   * @param {string} key - Cache key
   * @returns {boolean} True if deleted, false if not found
   */
  async delete(key) {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const cacheKey = key.startsWith(this.keyPrefix)
        ? key
        : `${this.keyPrefix}${key}`;
      const result = await this.client.del(cacheKey);
      return result > 0;
    } catch (error) {
      console.error("Redis DEL error:", error);
      return false;
    }
  }

  /**
   * Check if a key exists
   * @param {string} key - Cache key
   * @returns {boolean} True if exists
   */
  async has(key) {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const cacheKey = key.startsWith(this.keyPrefix)
        ? key
        : `${this.keyPrefix}${key}`;
      const result = await this.client.exists(cacheKey);
      return result === 1;
    } catch (error) {
      console.error("Redis EXISTS error:", error);
      return false;
    }
  }

  /**
   * Clear all cached items
   */
  async clear() {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const keys = await this.client.keys(`${this.keyPrefix}*`);
      if (keys.length > 0) {
        await this.client.del(keys);
      }
      return keys.length;
    } catch (error) {
      console.error("Redis CLEAR error:", error);
      throw error;
    }
  }

  /**
   * Get cache size (number of keys with the prefix)
   * @returns {number} Number of cached items
   */
  async size() {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const keys = await this.client.keys(`${this.keyPrefix}*`);
      return keys.length;
    } catch (error) {
      console.error("Redis SIZE error:", error);
      return 0;
    }
  }

  /**
   * Get cache statistics
   * @returns {Object} Cache statistics
   */
  async getStats() {
    if (!this.connected) {
      return {
        connected: false,
        size: 0,
        memoryUsage: 0,
      };
    }

    try {
      const info = await this.client.info("memory");
      const memoryUsage = this.parseMemoryInfo(info);
      const size = await this.size();

      return {
        connected: this.connected,
        size: size,
        memoryUsage: memoryUsage,
        redisUrl: this.redisUrl,
      };
    } catch (error) {
      console.error("Redis STATS error:", error);
      return {
        connected: false,
        size: 0,
        memoryUsage: 0,
        error: error.message,
      };
    }
  }

  /**
   * Parse memory information from Redis INFO command
   * @param {string} info - Redis INFO response
   * @returns {number} Memory usage in bytes
   */
  parseMemoryInfo(info) {
    const lines = info.split("\r\n");
    for (const line of lines) {
      if (line.startsWith("used_memory:")) {
        return parseInt(line.split(":")[1], 10);
      }
    }
    return 0;
  }

  /**
   * Get all keys in the cache
   * @returns {Array} Array of cache keys
   */
  async keys() {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const keys = await this.client.keys(`${this.keyPrefix}*`);
      return keys.map((key) => key.replace(this.keyPrefix, ""));
    } catch (error) {
      console.error("Redis KEYS error:", error);
      return [];
    }
  }

  /**
   * Set TTL for an existing key
   * @param {string} key - Cache key
   * @param {number} ttl - Time to live in seconds
   * @returns {boolean} True if TTL was set
   */
  async setTTL(key, ttl) {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const cacheKey = key.startsWith(this.keyPrefix)
        ? key
        : `${this.keyPrefix}${key}`;
      const result = await this.client.expire(cacheKey, ttl);
      return result === 1;
    } catch (error) {
      console.error("Redis EXPIRE error:", error);
      return false;
    }
  }

  /**
   * Get TTL for a key
   * @param {string} key - Cache key
   * @returns {number} TTL in seconds, -1 if no expiration, -2 if key doesn't exist
   */
  async getTTL(key) {
    if (!this.connected) {
      throw new Error("Redis is not connected");
    }

    try {
      const cacheKey = key.startsWith(this.keyPrefix)
        ? key
        : `${this.keyPrefix}${key}`;
      return await this.client.ttl(cacheKey);
    } catch (error) {
      console.error("Redis TTL error:", error);
      return -2;
    }
  }

  /**
   * Check if Redis is connected
   * @returns {boolean} Connection status
   */
  isConnected() {
    return this.connected;
  }
}

module.exports = RedisCache;
