# CLI Usage Guide

## Installation

### Global Installation (Recommended)

```powershell
npm install -g .
```

After global installation, you can use `caching-proxy` command from anywhere.

### Local Usage (Alternative)

```powershell
npm start -- --origin http://localhost:8080
```

## CLI Commands

### Basic Usage

```powershell
# Start proxy server with origin URL
caching-proxy --origin http://localhost:8080

# Start with custom port
caching-proxy --origin http://localhost:8080 -p 3001

# Start with Redis cache (requires Redis server running)
caching-proxy --origin http://localhost:8080 -c redis

# Start with custom cache TTL (2 hours)
caching-proxy --origin http://localhost:8080 --cache-ttl 7200
```

### Advanced Options

```powershell
# Full configuration example
caching-proxy \
  --origin http://api.example.com \
  --port 3000 \
  --cache-type memory \
  --cache-ttl 3600 \
  --max-cache-size 200 \
  --log-level debug \
  --request-timeout 10000

# Redis configuration
caching-proxy \
  --origin http://localhost:8080 \
  --cache-type redis \
  --redis-url redis://localhost:6379

# Disable CORS
caching-proxy --origin http://localhost:8080 --no-cors

# Disable cache headers
caching-proxy --origin http://localhost:8080 --no-cache-headers
```

### Subcommands

#### Start Command

```powershell
caching-proxy start --origin http://localhost:8080 -p 3000
```

#### Config Command (Show Configuration)

```powershell
caching-proxy config --origin http://localhost:8080 -p 4000
```

### Environment Variables

You can also use environment variables instead of CLI options:

```powershell
$env:TARGET_URL = "http://localhost:8080"
$env:PROXY_PORT = "3000"
$env:CACHE_TYPE = "memory"
$env:LOG_LEVEL = "debug"
caching-proxy
```

### Available Environment Variables

- `TARGET_URL` - URL of the server to proxy requests to
- `PROXY_PORT` - Port to run the proxy server on
- `CACHE_TYPE` - Cache type (memory or redis)
- `CACHE_TTL` - Cache time-to-live in seconds
- `MAX_CACHE_SIZE` - Maximum cache size for memory cache
- `REDIS_URL` - Redis connection URL
- `LOG_LEVEL` - Log level (error, warn, info, debug)
- `REQUEST_TIMEOUT` - Request timeout in milliseconds

## CLI Options Reference

| Short | Long                        | Description               | Default                |
| ----- | --------------------------- | ------------------------- | ---------------------- |
| `-V`  | `--version`                 | Show version number       |                        |
| `-h`  | `--help`                    | Show help                 |                        |
| `-p`  | `--port <number>`           | Proxy server port         | 3000                   |
|       | `--origin <url>`            | Origin server URL         | Required               |
| `-c`  | `--cache-type <type>`       | Cache type (memory/redis) | memory                 |
|       | `--cache-ttl <seconds>`     | Cache TTL in seconds      | 3600                   |
|       | `--max-cache-size <number>` | Max memory cache size     | 100                    |
|       | `--redis-url <url>`         | Redis connection URL      | redis://localhost:6379 |
|       | `--log-level <level>`       | Log level                 | info                   |
|       | `--request-timeout <ms>`    | Request timeout           | 30000                  |
|       | `--no-cors`                 | Disable CORS              | false                  |
|       | `--no-cache-headers`        | Disable cache headers     | false                  |

## Testing CLI

### Start Target Server

```powershell
node example-server.js
```

### Start Proxy Server

```powershell
caching-proxy -t http://localhost:8082 -p 3000
```

### Test Requests

```powershell
# Test API endpoint
Invoke-WebRequest -Uri "http://localhost:3000/api/test"

# Check cache statistics
Invoke-WebRequest -Uri "http://localhost:3000/cache/stats"

# Health check
Invoke-WebRequest -Uri "http://localhost:3000/health"

# Clear cache
Invoke-WebRequest -Uri "http://localhost:3000/cache" -Method DELETE
```

## Real-World Examples

### Development API Proxy

```powershell
# Cache API responses for faster development
caching-proxy -t https://jsonplaceholder.typicode.com -p 3000
```

### Local Microservice Cache

```powershell
# Cache responses from local microservice
caching-proxy -t http://localhost:8080 -p 3000 --cache-ttl 1800
```

### Production API Gateway

```powershell
# High-performance caching with Redis
caching-proxy \
  -t https://api.production.com \
  -p 3000 \
  -c redis \
  --redis-url redis://prod-redis:6379 \
  --cache-ttl 7200 \
  --log-level warn
```

### Debug Mode

```powershell
# Enable debug logging
caching-proxy -t http://localhost:8080 --log-level debug
```

## Tips

1. **Always specify target URL**: Use `-t` or `--target-url` option
2. **Use environment variables**: For production deployments
3. **Monitor cache stats**: Use `/cache/stats` endpoint
4. **Health checks**: Use `/health` endpoint for monitoring
5. **Clear cache**: Use `DELETE /cache` when needed
6. **Redis for scaling**: Use Redis cache type for distributed systems

## Troubleshooting

### Common Error: Redis Connection Refused

**Error Message:**

```
Redis Client Error: AggregateError [ECONNREFUSED]
```

**Solution:**

```powershell
# Quick fix: Use memory cache instead
caching-proxy -t http://localhost:8080 -c memory

# Or install Redis (see Redis Connection Issues section below)
```

### Port Already in Use

```powershell
# Use different port
caching-proxy -t http://localhost:8080 -p 3001
```

### Target Server Not Available

Check target server is running and accessible:

```powershell
Invoke-WebRequest -Uri "http://localhost:8080/health"
```

### Redis Connection Issues

**Install Redis on Windows:**

```powershell
# Option 1: Using Chocolatey
choco install redis-64 -y

# Option 2: Using Docker
docker run -d -p 6379:6379 --name redis redis:alpine

# Option 3: Download from GitHub releases
# https://github.com/MicrosoftArchive/redis/releases
```

**Start Redis:**

```powershell
# If installed via Chocolatey
redis-server

# If using Docker
docker start redis
```

**Test Redis Connection:**

```powershell
# Check Redis is running
redis-cli ping
# Should return: PONG

# Use different Redis URL
caching-proxy -t http://localhost:8080 --redis-url redis://localhost:6379
```

**Alternative: Use Memory Cache**
If Redis setup is complex, use memory cache instead:

```powershell
# Use memory cache (default)
caching-proxy -t http://localhost:8080 -c memory
# or simply
caching-proxy -t http://localhost:8080
```
