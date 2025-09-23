# Caching Proxy Server

A CLI tool that creates a caching proxy server to forward HTTP requests to a target server and cache the responses for improved performance.

## Features

- **HTTP Proxy**: Forward requests to any target server with transparent proxying
- **Multiple Cache Backends**: Choose between in-memory cache or Redis for distributed caching
- **Smart Caching**: Intelligent caching of GET requests with configurable TTL and size limits
- **CLI Interface**: Easy-to-use command-line tool with comprehensive configuration options
- **Health Monitoring**: Built-in health checks and detailed cache statistics endpoints
- **CORS Support**: Built-in Cross-Origin Resource Sharing support for web applications
- **Comprehensive Logging**: Detailed request logging with cache hit/miss information and performance metrics
- **Cache Control**: Respects HTTP cache headers and provides cache management endpoints
- **Auto Cleanup**: Automatic cleanup of expired cache entries with LRU eviction for memory cache
- **Performance Optimization**: Significant response time improvements for cached requests
- **Production Ready**: Configurable timeouts, error handling, and monitoring capabilities

## Installation

### From Source

```bash
# Clone the repository
git clone <repository-url>
cd proxy-server

# Install dependencies
npm install

# Install globally
npm install -g .
```

### Prerequisites

- Node.js 14.0.0 or higher
- Redis server (optional, for Redis cache backend)

## Quick Start

### Basic Usage

Start a caching proxy server that forwards requests to DummyJSON API:

```bash
caching-proxy --port 3000 --origin http://dummyjson.com
```

### Using Redis Cache

```bash
caching-proxy --port 3000 --origin http://localhost:8080 --cache-type redis --redis-url redis://localhost:6379
```

### Custom Configuration

```bash
caching-proxy --origin http://api.example.com \
  --port 3000 \
  --cache-type memory \
  --cache-ttl 3600 \
  --max-cache-size 200 \
  --log-level info
```

## CLI Usage

### Commands

#### Start Server (Default)

```bash
caching-proxy [options]
# or
caching-proxy start [options]
```

#### Show Configuration

```bash
caching-proxy config [options]
```

### Options

| Option                      | Description                                  | Default                  |
| --------------------------- | -------------------------------------------- | ------------------------ |
| `-p, --port <number>`       | Port to run the proxy server on              | `3000`                   |
| `-t, --target-url <url>`    | URL of the server to proxy requests to       | **Required**             |
| `-c, --cache-type <type>`   | Cache type (`memory` or `redis`)             | `memory`                 |
| `--cache-ttl <seconds>`     | Cache time-to-live in seconds                | `3600`                   |
| `--max-cache-size <number>` | Maximum cache size for memory cache          | `100`                    |
| `--redis-url <url>`         | Redis connection URL                         | `redis://localhost:6379` |
| `--log-level <level>`       | Log level (`error`, `warn`, `info`, `debug`) | `info`                   |
| `--request-timeout <ms>`    | Request timeout in milliseconds              | `30000`                  |
| `--no-cors`                 | Disable CORS support                         | `false`                  |
| `--no-cache-headers`        | Disable cache headers in responses           | `false`                  |

### Environment Variables

You can also configure the server using environment variables:

| Variable          | Description                            |
| ----------------- | -------------------------------------- |
| `PROXY_PORT`      | Port to run the proxy server on        |
| `TARGET_URL`      | URL of the server to proxy requests to |
| `CACHE_TYPE`      | Cache type (memory or redis)           |
| `CACHE_TTL`       | Cache time-to-live in seconds          |
| `MAX_CACHE_SIZE`  | Maximum cache size for memory cache    |
| `REDIS_URL`       | Redis connection URL                   |
| `LOG_LEVEL`       | Log level (error, warn, info, debug)   |
| `REQUEST_TIMEOUT` | Request timeout in milliseconds        |

## API Endpoints

### Health Check

```http
GET /health
```

Returns server health status and configuration information.

**Response:**

```json
{
  "status": "OK",
  "timestamp": "2025-09-22T10:30:00.000Z",
  "uptime": 3600.123,
  "cache": "memory",
  "targetUrl": "http://localhost:8080"
}
```

### Cache Statistics

```http
GET /cache/stats
```

Returns cache usage statistics.

**Response (Memory Cache):**

```json
{
  "size": 42,
  "maxSize": 100,
  "expired": 5,
  "memoryUsage": 1048576
}
```

**Response (Redis Cache):**

```json
{
  "connected": true,
  "size": 42,
  "memoryUsage": 2097152,
  "redisUrl": "redis://localhost:6379"
}
```

### Clear Cache

```http
DELETE /cache
```

Clears all cached entries.

**Response:**

```json
{
  "message": "Cache cleared successfully",
  "itemsCleared": 42
}
```

## Caching Behavior

### What Gets Cached

- GET requests with 2xx status codes
- Responses without Cache-Control: no-cache or Cache-Control: no-store headers
- Requests without authorization headers (by default)
- Responses that meet size and TTL requirements

### What Doesn't Get Cached

- POST, PUT, DELETE, PATCH requests
- Requests with authorization headers
- Responses with 4xx or 5xx status codes
- Responses with Cache-Control: no-cache or Cache-Control: no-store headers
- Responses exceeding configured size limits

### Cache Key Generation

Cache keys are generated based on:

- HTTP method
- Request URL (including query parameters)
- Request body (for non-GET requests)
- Relevant headers (`authorization`, `accept`, `accept-language`, `content-type`)

### TTL Handling

1. If response has `Cache-Control: max-age=N`, use N seconds
2. Otherwise, use the configured `cache-ttl` value
3. Default TTL is 1 hour (3600 seconds)

## Cache Types

### Memory Cache

**Key Features**:

- LRU (Least Recently Used) eviction policy
- Automatic cleanup of expired entries
- Real-time memory usage tracking and reporting

### Redis Cache

**Key Features**:

- Distributed caching with data persistence
- Advanced Redis features and data structures available
- Built-in replication and clustering support

## Response Headers

The proxy adds the following headers to responses (when `cache-headers` is enabled):

| Header        | Description    | Values          |
| ------------- | -------------- | --------------- |
| `X-Cache`     | Cache status   | `HIT` or `MISS` |
| `X-Cache-Key` | Cache key used | SHA-256 hash    |

## Examples

### Development Setup

```bash
# Start your API server
node api-server.js  # Running on port 8080

# Start the caching proxy
caching-proxy --target-url http://localhost:8080 --port 3000

# Test the proxy
curl http://localhost:3000/api/users
```

### Production Setup with Redis

```bash
# Start Redis
redis-server

# Start the proxy with production settings
caching-proxy \
  --target-url https://api.production.com \
  --port 3000 \
  --cache-type redis \
  --cache-ttl 1800 \
  --log-level warn \
  --request-timeout 10000
```

### Load Testing

```bash
# Install Apache Bench
sudo apt-get install apache2-utils

# Test without proxy
ab -n 1000 -c 10 http://localhost:8080/api/users

# Test with proxy (first run - cache misses)
ab -n 1000 -c 10 http://localhost:3000/api/users

# Test with proxy (subsequent runs - cache hits)
ab -n 1000 -c 10 http://localhost:3000/api/users
```

## Monitoring

### Logs

The server generates structured logs with the following information:

**Request Logs:**

```
2025-09-22T10:30:00.123Z [info]: GET /api/users - 200 - 45ms - Cache: MISS
```

**Cache Operation Logs:**

```
2025-09-22T10:30:00.124Z [debug]: Cache SET: a1b2c3... - SUCCESS
```

**Server Logs:**

```
2025-09-22T10:25:00.000Z [info]: Caching proxy server started {"port":3000,"targetUrl":"http://localhost:8080","cacheType":"memory"}
```

### Log Files

- `proxy.log`: All log messages
- `proxy-error.log`: Error messages only

Both files have automatic rotation (max 5MB, keep 5 files).

## Testing

### Run Tests

```bash
# Install dependencies
npm install

# Run all tests
npm test

# Run with coverage
npm run test:coverage
```

### Test Coverage

The test suite covers:

- Configuration loading and validation
- Memory cache operations
- Redis cache operations (requires Redis)
- Proxy request forwarding
- Cache hit/miss behavior
- Error handling
- Health check endpoints
- CORS functionality

### Health Monitoring

Monitor the proxy server:

```bash
# Check health
curl http://localhost:3000/health

# Check cache stats
curl http://localhost:3000/cache/stats

# Clear cache if needed
curl -X DELETE http://localhost:3000/cache
```

## License

MIT License
