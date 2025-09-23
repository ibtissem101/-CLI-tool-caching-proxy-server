/**
 * Logger utility for the caching proxy server
 */

const winston = require("winston");

class Logger {
  constructor(level = "info") {
    // Console format with colors
    const consoleFormat = winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.colorize(),
      winston.format.printf(({ level, message, timestamp, ...metadata }) => {
        let msg = `${timestamp} [${level}]: ${message}`;
        if (Object.keys(metadata).length > 0) {
          msg += ` ${JSON.stringify(metadata)}`;
        }
        return msg;
      })
    );

    // File format without colors
    const fileFormat = winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.printf(({ level, message, timestamp, ...metadata }) => {
        let msg = `${timestamp} [${level}]: ${message}`;
        if (Object.keys(metadata).length > 0) {
          msg += ` ${JSON.stringify(metadata)}`;
        }
        return msg;
      })
    );

    // Create logger with separate formats for different transports
    this.logger = winston.createLogger({
      level: level,
      transports: [
        new winston.transports.Console({
          format: consoleFormat,
        }),
        new winston.transports.File({
          filename: "proxy-error.log",
          level: "error",
          maxsize: 5242880, // 5MB
          maxFiles: 5,
          format: fileFormat,
        }),
        new winston.transports.File({
          filename: "proxy.log",
          maxsize: 5242880, // 5MB
          maxFiles: 5,
          format: fileFormat,
        }),
      ],
    });
  }

  /**
   * Log an info message
   * @param {string} message - Message to log
   * @param {Object} metadata - Additional metadata
   */
  info(message, metadata = {}) {
    this.logger.info(message, metadata);
  }

  /**
   * Log an error message
   * @param {string} message - Message to log
   * @param {Object} metadata - Additional metadata
   */
  error(message, metadata = {}) {
    this.logger.error(message, metadata);
  }

  /**
   * Log a warning message
   * @param {string} message - Message to log
   * @param {Object} metadata - Additional metadata
   */
  warn(message, metadata = {}) {
    this.logger.warn(message, metadata);
  }

  /**
   * Log a debug message
   * @param {string} message - Message to log
   * @param {Object} metadata - Additional metadata
   */
  debug(message, metadata = {}) {
    this.logger.debug(message, metadata);
  }

  /**
   * Log a request
   * @param {Object} req - Express request object
   * @param {number} statusCode - Response status code
   * @param {number} responseTime - Response time in milliseconds
   * @param {boolean} cacheHit - Whether the response was served from cache
   */
  logRequest(req, statusCode, responseTime, cacheHit = false) {
    const metadata = {
      method: req.method,
      url: req.url,
      statusCode: statusCode,
      responseTime: `${responseTime}ms`,
      cacheHit: cacheHit,
      userAgent: req.get("User-Agent"),
      ip: req.ip,
    };

    const message = `${req.method} ${
      req.url
    } - ${statusCode} - ${responseTime}ms - Cache: ${
      cacheHit ? "HIT" : "MISS"
    }`;

    if (statusCode >= 400) {
      this.error(message, metadata);
    } else {
      this.info(message, metadata);
    }
  }

  /**
   * Log cache operations
   * @param {string} operation - Cache operation (set, get, delete, etc.)
   * @param {string} key - Cache key
   * @param {boolean} success - Whether the operation was successful
   * @param {Object} metadata - Additional metadata
   */
  logCache(operation, key, success, metadata = {}) {
    const message = `Cache ${operation.toUpperCase()}: ${key} - ${
      success ? "SUCCESS" : "FAILED"
    }`;
    this.debug(message, { operation, key, success, ...metadata });
  }

  /**
   * Log server startup
   * @param {number} port - Server port
   * @param {string} targetUrl - Target server URL
   * @param {string} cacheType - Cache type (memory/redis)
   */
  logServerStart(port, targetUrl, cacheType) {
    this.info(`Caching proxy server started`, {
      port: port,
      targetUrl: targetUrl,
      cacheType: cacheType,
      pid: process.pid,
    });
  }

  /**
   * Log server shutdown
   */
  logServerShutdown() {
    this.info("Caching proxy server shutting down");
  }

  /**
   * Set log level
   * @param {string} level - Log level (error, warn, info, debug)
   */
  setLevel(level) {
    this.logger.level = level;
  }
}

module.exports = Logger;
