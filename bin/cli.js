#!/usr/bin/env node

/**
 * CLI tool for the caching proxy server
 */

const { Command } = require("commander");
const path = require("path");
const Config = require("../src/config");
const ProxyServer = require("../src/server");

const program = new Command();

program
  .name("caching-proxy")
  .description("A CLI tool that starts a caching proxy server")
  .version("1.0.0");

program
  .option(
    "-p, --port <number>",
    "port to run the proxy server on",
    (val) => parseInt(val, 10),
    3000
  )
  .option(
    "--origin <url>",
    "URL of the server to which requests will be forwarded"
  )
  .option("-c, --cache-type <type>", "cache type (memory or redis)", "memory")
  .option(
    "--cache-ttl <seconds>",
    "cache time-to-live in seconds",
    (val) => parseInt(val, 10),
    3600
  )
  .option(
    "--max-cache-size <number>",
    "maximum cache size for memory cache",
    (val) => parseInt(val, 10),
    100
  )
  .option("--redis-url <url>", "Redis connection URL", "redis://localhost:6379")
  .option("--log-level <level>", "log level (error, warn, info, debug)", "info")
  .option(
    "--request-timeout <ms>",
    "request timeout in milliseconds",
    (val) => parseInt(val, 10),
    30000
  )
  .option("--no-cors", "disable CORS support")
  .option("--no-cache-headers", "disable cache headers in responses")
  .action(async (options) => {
    try {
      // Create configuration
      const config = new Config();

      // Convert commander options to config format
      const configOptions = {
        port: options.port,
        targetUrl: options.origin,
        cacheType: options.cacheType,
        cacheTTL: options.cacheTtl,
        maxCacheSize: options.maxCacheSize,
        redisUrl: options.redisUrl,
        logLevel: options.logLevel,
        requestTimeout: options.requestTimeout,
        corsEnabled: options.cors !== false, // Handle --no-cors flag
        cacheHeaders: options.cacheHeaders !== false, // Handle --no-cache-headers flag
      };

      config.load(configOptions);
      config.validate();

      // Create and start server
      const server = new ProxyServer(config);
      await server.start();
    } catch (error) {
      if (error.code === "EADDRINUSE") {
        console.error(`\n❌ Error: Port ${options.port} is already in use.`);
        console.error(`💡 Try using a different port:`);
        console.error(
          `   caching-proxy --port ${options.port + 1} --origin ${
            options.origin
          }`
        );
        console.error(`💡 Or stop the process using that port and try again.`);
      } else if (error.code === "ECONNREFUSED") {
        console.error(
          `\n❌ Error: Cannot connect to origin server at ${options.origin}`
        );
        console.error(
          `💡 Make sure the origin server is running and accessible.`
        );
      } else {
        console.error("\n❌ Error starting proxy server:", error.message);
      }
      process.exit(1);
    }
  });

// Add subcommands
program
  .command("start")
  .description("start the caching proxy server")
  .option(
    "-p, --port <number>",
    "port to run the proxy server on",
    (val) => parseInt(val, 10),
    3000
  )
  .option(
    "--origin <url>",
    "URL of the server to which requests will be forwarded"
  )
  .option("-c, --cache-type <type>", "cache type (memory or redis)", "memory")
  .option(
    "--cache-ttl <seconds>",
    "cache time-to-live in seconds",
    (val) => parseInt(val, 10),
    3600
  )
  .option(
    "--max-cache-size <number>",
    "maximum cache size for memory cache",
    (val) => parseInt(val, 10),
    100
  )
  .option("--redis-url <url>", "Redis connection URL", "redis://localhost:6379")
  .option("--log-level <level>", "log level (error, warn, info, debug)", "info")
  .option(
    "--request-timeout <ms>",
    "request timeout in milliseconds",
    (val) => parseInt(val, 10),
    30000
  )
  .option("--no-cors", "disable CORS support")
  .option("--no-cache-headers", "disable cache headers in responses")
  .action(async (options) => {
    try {
      // Create configuration
      const config = new Config();

      // Convert commander options to config format
      const configOptions = {
        port: options.port,
        targetUrl: options.origin,
        cacheType: options.cacheType,
        cacheTTL: options.cacheTtl,
        maxCacheSize: options.maxCacheSize,
        redisUrl: options.redisUrl,
        logLevel: options.logLevel,
        requestTimeout: options.requestTimeout,
        corsEnabled: options.cors !== false, // Handle --no-cors flag
        cacheHeaders: options.cacheHeaders !== false, // Handle --no-cache-headers flag
      };

      config.load(configOptions);
      config.validate();

      // Create and start server
      const server = new ProxyServer(config);
      await server.start();
    } catch (error) {
      if (error.code === "EADDRINUSE") {
        console.error(`\n❌ Error: Port ${options.port} is already in use.`);
        console.error(`💡 Try using a different port:`);
        console.error(
          `   caching-proxy start --port ${options.port + 1} --origin ${
            options.origin
          }`
        );
        console.error(`💡 Or stop the process using that port and try again.`);
      } else if (error.code === "ECONNREFUSED") {
        console.error(
          `\n❌ Error: Cannot connect to origin server at ${options.origin}`
        );
        console.error(
          `💡 Make sure the origin server is running and accessible.`
        );
      } else {
        console.error("\n❌ Error starting proxy server:", error.message);
      }
      process.exit(1);
    }
  });

program
  .command("config")
  .description("show current configuration")
  .option(
    "-p, --port <number>",
    "port to run the proxy server on",
    (val) => parseInt(val, 10),
    3000
  )
  .option(
    "--origin <url>",
    "URL of the server to which requests will be forwarded"
  )
  .option("-c, --cache-type <type>", "cache type (memory or redis)", "memory")
  .option(
    "--cache-ttl <seconds>",
    "cache time-to-live in seconds",
    (val) => parseInt(val, 10),
    3600
  )
  .option(
    "--max-cache-size <number>",
    "maximum cache size for memory cache",
    (val) => parseInt(val, 10),
    100
  )
  .option("--redis-url <url>", "Redis connection URL", "redis://localhost:6379")
  .option("--log-level <level>", "log level (error, warn, info, debug)", "info")
  .option(
    "--request-timeout <ms>",
    "request timeout in milliseconds",
    (val) => parseInt(val, 10),
    30000
  )
  .option("--no-cors", "disable CORS support")
  .option("--no-cache-headers", "disable cache headers in responses")
  .action((options) => {
    try {
      // Create configuration
      const config = new Config();

      // Convert commander options to config format
      const configOptions = {
        port: options.port,
        targetUrl: options.origin,
        cacheType: options.cacheType,
        cacheTTL: options.cacheTtl,
        maxCacheSize: options.maxCacheSize,
        redisUrl: options.redisUrl,
        logLevel: options.logLevel,
        requestTimeout: options.requestTimeout,
        corsEnabled: options.cors !== false, // Handle --no-cors flag
        cacheHeaders: options.cacheHeaders !== false, // Handle --no-cache-headers flag
      };

      config.load(configOptions);

      console.log("Current Configuration:");
      console.log("=====================");
      const allConfig = config.getAll();
      Object.keys(allConfig).forEach((key) => {
        console.log(`${key}: ${allConfig[key]}`);
      });
    } catch (error) {
      console.error("Error loading configuration:", error.message);
      process.exit(1);
    }
  });

// Add help examples
program.on("--help", () => {
  console.log("");
  console.log("Examples:");
  console.log("  $ caching-proxy --origin http://localhost:8080 --port 3000");
  console.log(
    "  $ caching-proxy start --origin http://api.example.com -p 3000 -c redis"
  );
  console.log(
    "  $ caching-proxy --origin http://localhost:8080 --cache-type memory --max-cache-size 200"
  );
  console.log(
    "  $ caching-proxy --origin http://localhost:8080 --cache-ttl 7200 --log-level debug"
  );
  console.log("");
  console.log("Environment Variables:");
  console.log("  PROXY_PORT          Port to run the proxy server on");
  console.log("  TARGET_URL          URL of the server to proxy requests to");
  console.log("  CACHE_TYPE          Cache type (memory or redis)");
  console.log("  CACHE_TTL           Cache time-to-live in seconds");
  console.log("  MAX_CACHE_SIZE      Maximum cache size for memory cache");
  console.log("  REDIS_URL           Redis connection URL");
  console.log("  LOG_LEVEL           Log level (error, warn, info, debug)");
  console.log("  REQUEST_TIMEOUT     Request timeout in milliseconds");
  console.log("");
  console.log("Health Check:");
  console.log("  GET /health         Server health status");
  console.log("  GET /cache/stats    Cache statistics");
  console.log("  DELETE /cache       Clear all cached entries");
});

// Handle unknown commands
program.on("command:*", () => {
  console.error(
    "Invalid command: %s\nSee --help for a list of available commands.",
    program.args.join(" ")
  );
  process.exit(1);
});

// Show help if no arguments provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
  process.exit(1);
}

// Parse command line arguments
program.parse(process.argv);
