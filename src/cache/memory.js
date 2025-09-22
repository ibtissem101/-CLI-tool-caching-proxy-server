/**
 * In-memory cache implementation with TTL and LRU eviction
 */

const crypto = require("crypto");

class MemoryCache {
  constructor(maxSize = 100, defaultTTL = 3600) {
    this.cache = new Map();
    this.maxSize = maxSize;
    this.defaultTTL = defaultTTL; // in seconds
    this.accessOrder = new Map(); // For LRU tracking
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
    return crypto.createHash("sha256").update(keyString).digest("hex");
  }

  /**
   * Set a value in the cache
   * @param {string} key - Cache key
   * @param {*} value - Value to cache
   * @param {number} ttl - Time to live in seconds (optional)
   */
  set(key, value, ttl = null) {
    const expiresAt = Date.now() + (ttl || this.defaultTTL) * 1000;

    // If cache is at max capacity and this is a new key, remove LRU item
    if (!this.cache.has(key) && this.cache.size >= this.maxSize) {
      this.evictLRU();
    }

    this.cache.set(key, {
      value: value,
      expiresAt: expiresAt,
      createdAt: Date.now(),
    });

    // Update access order for LRU
    this.accessOrder.set(key, Date.now());
  }

  /**
   * Get a value from the cache
   * @param {string} key - Cache key
   * @returns {*} Cached value or null if not found/expired
   */
  get(key) {
    const item = this.cache.get(key);

    if (!item) {
      return null;
    }

    // Check if expired
    if (Date.now() > item.expiresAt) {
      this.delete(key);
      return null;
    }

    // Update access order for LRU
    this.accessOrder.set(key, Date.now());

    return item.value;
  }

  /**
   * Delete a value from the cache
   * @param {string} key - Cache key
   * @returns {boolean} True if deleted, false if not found
   */
  delete(key) {
    const deleted = this.cache.delete(key);
    this.accessOrder.delete(key);
    return deleted;
  }

  /**
   * Check if a key exists and is not expired
   * @param {string} key - Cache key
   * @returns {boolean} True if exists and not expired
   */
  has(key) {
    const item = this.cache.get(key);

    if (!item) {
      return false;
    }

    // Check if expired
    if (Date.now() > item.expiresAt) {
      this.delete(key);
      return false;
    }

    return true;
  }

  /**
   * Clear all cached items
   */
  clear() {
    this.cache.clear();
    this.accessOrder.clear();
  }

  /**
   * Get cache size
   * @returns {number} Number of cached items
   */
  size() {
    return this.cache.size;
  }

  /**
   * Get cache statistics
   * @returns {Object} Cache statistics
   */
  getStats() {
    let expired = 0;
    const now = Date.now();

    for (const [key, item] of this.cache.entries()) {
      if (now > item.expiresAt) {
        expired++;
      }
    }

    return {
      size: this.cache.size,
      maxSize: this.maxSize,
      expired: expired,
      memoryUsage: this.getMemoryUsage(),
    };
  }

  /**
   * Clean up expired entries
   */
  cleanup() {
    const now = Date.now();
    const expiredKeys = [];

    for (const [key, item] of this.cache.entries()) {
      if (now > item.expiresAt) {
        expiredKeys.push(key);
      }
    }

    expiredKeys.forEach((key) => this.delete(key));
    return expiredKeys.length;
  }

  /**
   * Evict least recently used item
   */
  evictLRU() {
    if (this.accessOrder.size === 0) {
      return;
    }

    // Find the key with the oldest access time
    let oldestKey = null;
    let oldestTime = Infinity;

    for (const [key, accessTime] of this.accessOrder.entries()) {
      if (accessTime < oldestTime) {
        oldestTime = accessTime;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.delete(oldestKey);
    }
  }

  /**
   * Estimate memory usage
   * @returns {number} Estimated memory usage in bytes
   */
  getMemoryUsage() {
    let totalSize = 0;

    for (const [key, item] of this.cache.entries()) {
      // Rough estimation of memory usage
      totalSize += key.length * 2; // UTF-16 encoding
      totalSize += JSON.stringify(item).length * 2;
    }

    return totalSize;
  }

  /**
   * Get all keys in the cache
   * @returns {Array} Array of cache keys
   */
  keys() {
    return Array.from(this.cache.keys());
  }

  /**
   * Start periodic cleanup of expired entries
   * @param {number} interval - Cleanup interval in milliseconds
   */
  startPeriodicCleanup(interval = 60000) {
    // Default: 1 minute
    this.cleanupInterval = setInterval(() => {
      const cleaned = this.cleanup();
      if (cleaned > 0) {
        console.log(`Cleaned up ${cleaned} expired cache entries`);
      }
    }, interval);
  }

  /**
   * Stop periodic cleanup
   */
  stopPeriodicCleanup() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}

module.exports = MemoryCache;
