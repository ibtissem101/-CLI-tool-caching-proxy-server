// Jest setup file
process.env.NODE_ENV = "test";

// Increase timeout for slow tests
jest.setTimeout(90000); // Increase to 90 seconds for slow startup

// Suppress console output during tests unless there are errors
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

beforeAll(() => {
  console.log = (...args) => {
    if (process.env.TEST_VERBOSE) {
      originalConsoleLog.apply(console, args);
    }
  };

  console.error = (...args) => {
    // Only show errors that are not expected Redis connection failures
    if (
      process.env.TEST_VERBOSE ||
      !args[0]?.toString().includes("Redis Client Error")
    ) {
      originalConsoleError.apply(console, args);
    }
  };
});

afterAll(() => {
  console.log = originalConsoleLog;
  console.error = originalConsoleError;
});
