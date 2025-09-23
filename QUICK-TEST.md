# Test CLI Commands

## Basic Test - DummyJSON API

```powershell
# Start the proxy server
caching-proxy --port 3000 --origin http://dummyjson.com

# In another terminal, test the proxy:
Invoke-WebRequest -Uri "http://localhost:3000/products/1"
Invoke-WebRequest -Uri "http://localhost:3000/users/1"
Invoke-WebRequest -Uri "http://localhost:3000/posts/1"

# Check cache statistics
Invoke-WebRequest -Uri "http://localhost:3000/cache/stats"

# Check health status
Invoke-WebRequest -Uri "http://localhost:3000/health"
```

## Memory Cache Test

```powershell
# Start with memory cache (default)
caching-proxy --port 3000 --origin https://jsonplaceholder.typicode.com

# Test requests
Invoke-WebRequest -Uri "http://localhost:3000/posts/1"
Invoke-WebRequest -Uri "http://localhost:3000/posts/1"  # Should be cache HIT
```

## Redis Cache Test (requires Docker Redis)

```powershell
# Start Redis in Docker
docker run -d -p 6379:6379 redis:alpine

# Start proxy with Redis
caching-proxy --port 3000 --origin https://jsonplaceholder.typicode.com --cache-type redis

# Test requests
Invoke-WebRequest -Uri "http://localhost:3000/posts/1"
Invoke-WebRequest -Uri "http://localhost:3000/posts/1"  # Should be cache HIT
```

## Configuration Test

```powershell
# Show configuration
caching-proxy config --port 3000 --origin http://localhost:8080

# Test different options
caching-proxy --port 4000 --origin http://dummyjson.com --cache-ttl 1800 --log-level debug
```

## Performance Test

```powershell
# Test cache performance
caching-proxy --port 3000 --origin http://dummyjson.com --max-cache-size 50

# Make multiple requests to see caching in action
for ($i=1; $i -le 10; $i++) {
    Invoke-WebRequest -Uri "http://localhost:3000/products/$i" | Out-Null
    Write-Host "Fetched product $i"
}

# Check cache stats
Invoke-WebRequest -Uri "http://localhost:3000/cache/stats"
```

## Expected Results

✅ **Server starts successfully** with the specified port and origin  
✅ **Requests are forwarded** to the origin server  
✅ **Cache headers show** MISS on first request, HIT on subsequent  
✅ **Cache statistics** show cached items and memory usage  
✅ **Health endpoint** returns server status and uptime  
✅ **Configuration** displays current settings
