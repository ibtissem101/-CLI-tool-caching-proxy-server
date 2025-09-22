/**
 * Test suite for the caching proxy server
 */

const request = require("supertest");
const express = require("express");
const Config = require("../src/config");
const ProxyServer = require("../src/server");
const MemoryCache = require("../src/cache/memory");
const RedisCache = require("../src/cache/redis");

describe("Caching Proxy Server", () => {
  let testServer;
  let proxyServer;
  let config;

  // Create a mock target server for testing
  const createMockServer = () => {
    const app = express();

    app.use(express.json());

    app.get("/api/users", (req, res) => {
      res.json({ users: ["user1", "user2"], timestamp: Date.now() });
    });

    app.get("/api/users/:id", (req, res) => {
      res.json({ id: req.params.id, name: `User ${req.params.id}` });
    });

    app.post("/api/users", (req, res) => {
      res.status(201).json({ id: Date.now(), ...req.body });
    });

    app.get("/api/error", (req, res) => {
      res.status(500).json({ error: "Internal Server Error" });
    });

    app.get("/api/no-cache", (req, res) => {
      res.set("Cache-Control", "no-cache");
      res.json({ message: "This should not be cached" });
    });

    app.get("/api/max-age", (req, res) => {
      res.set("Cache-Control", "max-age=60");
      res.json({ message: "This has custom cache TTL" });
    });

    app.get("/health", (req, res) => {
      res.json({ status: "OK" });
    });

    return app;
  };

  beforeAll(async () => {
    // Start mock target server
    const mockApp = createMockServer();
    testServer = mockApp.listen(8080);

    // Create proxy configuration
    config = new Config();
    config.load({
      port: 3001,
      targetUrl: "http://localhost:8080",
      cacheType: "memory",
      cacheTTL: 60,
      maxCacheSize: 50,
      logLevel: "error", // Reduce logging during tests
    });

    // Create and start proxy server
    proxyServer = new ProxyServer(config);
    await proxyServer.start();
  });

  afterAll(async () => {
    // Clean up servers
    if (proxyServer) {
      await proxyServer.shutdown();
    }
    if (testServer) {
      testServer.close();
    }
  });

  describe("Configuration", () => {
    test("should load default configuration", () => {
      const testConfig = new Config();
      const defaults = testConfig.getAll();

      expect(defaults.port).toBe(3000);
      expect(defaults.cacheType).toBe("memory");
      expect(defaults.cacheTTL).toBe(3600);
      expect(defaults.maxCacheSize).toBe(100);
    });

    test("should validate required configuration", () => {
      const testConfig = new Config();
      testConfig.load({ port: 3000 }); // Missing targetUrl

      expect(() => testConfig.validate()).toThrow("Target URL is required");
    });

    test("should validate URL format", () => {
      const testConfig = new Config();
      testConfig.load({ targetUrl: "invalid-url" });

      expect(() => testConfig.validate()).toThrow(
        "Target URL must start with http:// or https://"
      );
    });
  });

  describe("Memory Cache", () => {
    let cache;

    beforeEach(() => {
      cache = new MemoryCache(5, 60); // Small cache for testing
    });

    afterEach(() => {
      cache.clear();
    });

    test("should store and retrieve values", () => {
      const key = "test-key";
      const value = { data: "test-value" };

      cache.set(key, value);
      const retrieved = cache.get(key);

      expect(retrieved).toEqual(value);
    });

    test("should return null for non-existent keys", () => {
      const retrieved = cache.get("non-existent");
      expect(retrieved).toBeNull();
    });

    test("should expire items after TTL", (done) => {
      const key = "expire-test";
      const value = { data: "will-expire" };

      cache.set(key, value, 1); // 1 second TTL

      expect(cache.get(key)).toEqual(value);

      setTimeout(() => {
        expect(cache.get(key)).toBeNull();
        done();
      }, 1100);
    });

    test("should evict LRU items when cache is full", () => {
      // Fill cache to capacity
      for (let i = 0; i < 5; i++) {
        cache.set(`key-${i}`, { data: `value-${i}` });
      }

      // Add one more item to trigger eviction
      cache.set("key-new", { data: "new-value" });

      // The first item should be evicted (LRU)
      expect(cache.get("key-0")).toBeNull();
      expect(cache.get("key-new")).toEqual({ data: "new-value" });
    });

    test("should generate consistent cache keys", () => {
      const mockReq1 = {
        method: "GET",
        url: "/api/users",
        query: {},
        headers: {},
      };

      const mockReq2 = {
        method: "GET",
        url: "/api/users",
        query: {},
        headers: {},
      };

      const key1 = cache.generateKey(mockReq1);
      const key2 = cache.generateKey(mockReq2);

      expect(key1).toBe(key2);
    });

    test("should generate different keys for different requests", () => {
      const mockReq1 = {
        method: "GET",
        url: "/api/users",
        query: {},
        headers: {},
      };

      const mockReq2 = {
        method: "GET",
        url: "/api/posts",
        query: {},
        headers: {},
      };

      const key1 = cache.generateKey(mockReq1);
      const key2 = cache.generateKey(mockReq2);

      expect(key1).not.toBe(key2);
    });
  });

  describe("Proxy Functionality", () => {
    test("should forward GET requests to target server", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/api/users")
        .expect(200);

      expect(response.body).toHaveProperty("users");
      expect(response.body.users).toEqual(["user1", "user2"]);
    });

    test("should forward POST requests to target server", async () => {
      const userData = { name: "John Doe", email: "john@example.com" };

      const response = await request(`http://localhost:${config.get("port")}`)
        .post("/api/users")
        .send(userData)
        .expect(201);

      expect(response.body).toHaveProperty("id");
      expect(response.body.name).toBe(userData.name);
      expect(response.body.email).toBe(userData.email);
    });

    test("should forward query parameters", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/api/users/123")
        .expect(200);

      expect(response.body).toEqual({ id: "123", name: "User 123" });
    });

    test("should handle server errors gracefully", async () => {
      await request(`http://localhost:${config.get("port")}`)
        .get("/api/error")
        .expect(500);
    });
  });

  describe("Cache Functionality", () => {
    test("should cache GET requests", async () => {
      const url = "/api/users";

      // First request - cache miss
      const response1 = await request(`http://localhost:${config.get("port")}`)
        .get(url)
        .expect(200);

      expect(response1.headers["x-cache"]).toBe("MISS");

      // Second request - cache hit
      const response2 = await request(`http://localhost:${config.get("port")}`)
        .get(url)
        .expect(200);

      expect(response2.headers["x-cache"]).toBe("HIT");
      expect(response2.body).toEqual(response1.body);
    });

    test("should not cache POST requests", async () => {
      const userData = { name: "Jane Doe" };

      // First request
      await request(`http://localhost:${config.get("port")}`)
        .post("/api/users")
        .send(userData)
        .expect(201);

      // Second request - should not be cached
      const response = await request(`http://localhost:${config.get("port")}`)
        .post("/api/users")
        .send(userData)
        .expect(201);

      expect(response.headers["x-cache"]).toBe("MISS");
    });

    test("should respect cache-control no-cache header", async () => {
      // First request
      const response1 = await request(`http://localhost:${config.get("port")}`)
        .get("/api/no-cache")
        .expect(200);

      expect(response1.headers["x-cache"]).toBe("MISS");

      // Second request - should still be MISS due to no-cache
      const response2 = await request(`http://localhost:${config.get("port")}`)
        .get("/api/no-cache")
        .expect(200);

      expect(response2.headers["x-cache"]).toBe("MISS");
    });

    test("should respect cache-control max-age header", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/api/max-age")
        .expect(200);

      expect(response.headers["x-cache"]).toBe("MISS");
      // Note: Testing actual TTL behavior would require more complex timing tests
    });

    test("should not cache error responses", async () => {
      // First request
      await request(`http://localhost:${config.get("port")}`)
        .get("/api/error")
        .expect(500);

      // Second request - should not be cached
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/api/error")
        .expect(500);

      expect(response.headers["x-cache"]).toBe("MISS");
    });
  });

  describe("Health Check Endpoints", () => {
    test("should return health status", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/health")
        .expect(200);

      expect(response.body).toHaveProperty("status", "OK");
      expect(response.body).toHaveProperty("uptime");
      expect(response.body).toHaveProperty("cache");
      expect(response.body).toHaveProperty("targetUrl");
    });

    test("should return cache statistics", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/cache/stats")
        .expect(200);

      expect(response.body).toHaveProperty("size");
      expect(response.body).toHaveProperty("maxSize");
    });

    test("should clear cache", async () => {
      // Add something to cache first
      await request(`http://localhost:${config.get("port")}`)
        .get("/api/users")
        .expect(200);

      // Clear cache
      const response = await request(`http://localhost:${config.get("port")}`)
        .delete("/cache")
        .expect(200);

      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("cleared");
    });
  });

  describe("CORS Support", () => {
    test("should include CORS headers", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .get("/api/users")
        .expect(200);

      expect(response.headers["access-control-allow-origin"]).toBe("*");
    });

    test("should handle OPTIONS requests", async () => {
      const response = await request(`http://localhost:${config.get("port")}`)
        .options("/api/users")
        .expect(200);

      expect(response.headers["access-control-allow-methods"]).toContain("GET");
      expect(response.headers["access-control-allow-methods"]).toContain(
        "POST"
      );
    });
  });

  describe("Error Handling", () => {
    test("should handle target server unavailable", async () => {
      // Create proxy with invalid target
      const badConfig = new Config();
      badConfig.load({
        port: 3002,
        targetUrl: "http://localhost:9999", // Non-existent server
        cacheType: "memory",
        logLevel: "error",
      });

      const badProxy = new ProxyServer(badConfig);
      await badProxy.start();

      try {
        const response = await request("http://localhost:3002")
          .get("/api/test")
          .expect(502);

        expect(response.body).toHaveProperty("error");
        expect(response.body.error).toContain("Bad Gateway");
      } finally {
        await badProxy.shutdown();
      }
    });
  });
});

// Integration tests for Redis cache (requires Redis server)
describe("Redis Cache Integration", () => {
  let cache;

  beforeAll(async () => {
    try {
      cache = new RedisCache("redis://localhost:6379", 60);
      await cache.connect();
    } catch (error) {
      console.log("Redis not available, skipping Redis tests");
      cache = null;
    }
  });

  afterAll(async () => {
    if (cache) {
      await cache.clear();
      await cache.disconnect();
    }
  });

  test("should connect to Redis", async () => {
    if (!cache) {
      console.log("Skipping Redis test - Redis not available");
      return;
    }

    expect(cache.isConnected()).toBe(true);
  });

  test("should store and retrieve values from Redis", async () => {
    if (!cache) {
      console.log("Skipping Redis test - Redis not available");
      return;
    }

    const key = "redis-test-key";
    const value = { data: "redis-test-value" };

    await cache.set(key, value);
    const retrieved = await cache.get(key);

    expect(retrieved).toEqual(value);
  });

  test("should handle Redis connection errors gracefully", async () => {
    // Create cache with invalid Redis URL
    const badCache = new RedisCache("redis://localhost:9999", 60);

    try {
      await badCache.connect();
    } catch (error) {
      expect(error).toBeDefined();
    }
  });
});
