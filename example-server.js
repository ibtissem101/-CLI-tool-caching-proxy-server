// Simple test server for testing the proxy
const express = require("express");
const app = express();

app.use(express.json());

// Root endpoint
app.get("/", (req, res) => {
  res.json({
    message: "Target server is running!",
    timestamp: Date.now(),
    endpoints: [
      "GET /api/test",
      "GET /api/users",
      "POST /api/users",
      "GET /api/slow",
    ],
  });
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Test endpoints
app.get("/api/test", (req, res) => {
  res.json({
    message: "Hello from target server!",
    timestamp: Date.now(),
    method: "GET",
  });
});

app.get("/api/users", (req, res) => {
  res.json({
    users: ["Alice", "Bob", "Charlie"],
    timestamp: Date.now(),
  });
});

app.post("/api/users", (req, res) => {
  res.status(201).json({
    id: Date.now(),
    ...req.body,
    message: "User created",
  });
});

app.get("/api/slow", (req, res) => {
  // Simulate slow response
  setTimeout(() => {
    res.json({
      message: "This was a slow response",
      timestamp: Date.now(),
    });
  }, 2000);
});

const port = 8082;
app.listen(port, () => {
  console.log(`🎯 Target server running on http://localhost:${port}`);
  console.log("Available endpoints:");
  console.log("• GET  /api/test");
  console.log("• GET  /api/users");
  console.log("• POST /api/users");
  console.log("• GET  /api/slow");
});
