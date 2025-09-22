/**
 * Configuration module for the caching proxy server
 */

class Config {
  constructor() {
    this.defaults = {
      port: 3000,
      targetUrl: null,
      cacheType: "memory", // 'memory' or 'redis'
      cacheTTL: 3600, // Cache time-to-live in seconds (1 hour default)
      maxCacheSize: 100, // Maximum number of cached responses for memory cache
      redisUrl: "redis://localhost:6379",
      logLevel: "info",
      corsEnabled: true,
      requestTimeout: 30000, // 30 seconds
      cacheHeaders: true, // Whether to include cache hit/miss headers in response
    };

    this.config = { ...this.defaults };
  }

  /**
   * Load configuration from environment variables and command line options
   * @param {Object} options - Command line options
   */
  load(options = {}) {
    // Override with environment variables
    if (process.env.PROXY_PORT) {
      this.config.port = parseInt(process.env.PROXY_PORT, 10);
    }
    if (process.env.TARGET_URL) {
      this.config.targetUrl = process.env.TARGET_URL;
    }
    if (process.env.CACHE_TYPE) {
      this.config.cacheType = process.env.CACHE_TYPE;
    }
    if (process.env.CACHE_TTL) {
      this.config.cacheTTL = parseInt(process.env.CACHE_TTL, 10);
    }
    if (process.env.MAX_CACHE_SIZE) {
      this.config.maxCacheSize = parseInt(process.env.MAX_CACHE_SIZE, 10);
    }
    if (process.env.REDIS_URL) {
      this.config.redisUrl = process.env.REDIS_URL;
    }
    if (process.env.LOG_LEVEL) {
      this.config.logLevel = process.env.LOG_LEVEL;
    }
    if (process.env.REQUEST_TIMEOUT) {
      this.config.requestTimeout = parseInt(process.env.REQUEST_TIMEOUT, 10);
    }

    // Override with command line options
    Object.keys(options).forEach((key) => {
      if (
        options[key] !== undefined &&
        options[key] !== null &&
        this.config.hasOwnProperty(key)
      ) {
        this.config[key] = options[key];
      }
    });

    return this.config;
  }

  /**
   * Get a configuration value
   * @param {string} key - Configuration key
   * @returns {*} Configuration value
   */
  get(key) {
    return this.config[key];
  }

  /**
   * Set a configuration value
   * @param {string} key - Configuration key
   * @param {*} value - Configuration value
   */
  set(key, value) {
    this.config[key] = value;
  }

  /**
   * Get all configuration
   * @returns {Object} All configuration
   */
  getAll() {
    return { ...this.config };
  }

  /**
   * Validate the configuration
   * @throws {Error} If configuration is invalid
   */
  validate() {
    if (!this.config.targetUrl) {
      throw new Error(
        "Target URL is required. Use --target-url option or set TARGET_URL environment variable."
      );
    }

    if (
      !this.config.targetUrl.startsWith("http://") &&
      !this.config.targetUrl.startsWith("https://")
    ) {
      throw new Error("Target URL must start with http:// or https://");
    }

    if (this.config.port < 1 || this.config.port > 65535) {
      throw new Error("Port must be between 1 and 65535");
    }

    if (!["memory", "redis"].includes(this.config.cacheType)) {
      throw new Error('Cache type must be either "memory" or "redis"');
    }

    if (this.config.cacheTTL < 0) {
      throw new Error("Cache TTL must be non-negative");
    }

    if (this.config.maxCacheSize < 1) {
      throw new Error("Max cache size must be positive");
    }

    if (!["error", "warn", "info", "debug"].includes(this.config.logLevel)) {
      throw new Error("Log level must be one of: error, warn, info, debug");
    }
  }
}

module.exports = Config;
