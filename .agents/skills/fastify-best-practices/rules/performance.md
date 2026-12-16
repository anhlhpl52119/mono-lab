---
name: performance
description: Performance optimization for Fastify applications
metadata:
  tags: performance, optimization, speed, benchmarking
---

# Performance Optimization

## Fastify is Fast by Default

Fastify is designed for performance. Key optimizations are built-in:

- Fast JSON serialization with `fast-json-stringify`
- Efficient routing with `find-my-way`
- Schema-based validation with `ajv` (compiled validators)
- Low overhead request/response handling

## Use @fastify/under-pressure for Load Shedding

Protect your application from overload with `@fastify/under-pressure`:

```typescript
import underPressure from "@fastify/under-pressure";

app.register(underPressure, {
  maxEventLoopDelay: 1000, // Max event loop delay in ms
  maxHeapUsedBytes: 1000000000, // Max heap used (~1GB)
  maxRssBytes: 1500000000, // Max RSS (~1.5GB)
  maxEventLoopUtilization: 0.98, // Max event loop utilization
  pressureHandler: (request, reply, type, value) => {
    reply.code(503).send({
      error: "Service Unavailable",
      message: `Server under pressure: ${type}`,
    });
  },
});

// Health check that respects pressure
app.get("/health", async (request, reply) => {
  return { status: "ok" };
});
```

## Always Define Response Schemas

Response schemas enable fast-json-stringify, which is significantly faster than JSON.stringify:

```typescript
// FAST - uses fast-json-stringify
app.get(
  "/users",
  {
    schema: {
      response: {
        200: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              email: { type: "string" },
            },
          },
        },
      },
    },
  },
  async () => {
    return db.users.findAll();
  },
);

// SLOW - uses JSON.stringify
app.get("/users-slow", async () => {
  return db.users.findAll();
});
```

## Avoid Dynamic Schema Compilation

Add schemas at startup, not at request time:

```typescript
// GOOD - schemas compiled at startup
app.addSchema({ $id: 'user', ... });

app.get('/users', {
  schema: { response: { 200: { $ref: 'user#' } } },
}, handler);

// BAD - schema compiled per request
app.get('/users', async (request, reply) => {
  const schema = getSchemaForUser(request.user);
  // This is slow!
});
```

## Use Logger Wisely

Pino is fast, but excessive logging has overhead:

```typescript
import Fastify from "fastify";

// Set log level via environment variable
const app = Fastify({
  logger: {
    level: Bun.env.LOG_LEVEL || "info",
  },
});

// Avoid logging large objects
app.get("/data", async (request) => {
  // BAD - logs entire payload
  request.log.info({ data: largeObject }, "Processing");

  // GOOD - log only what's needed
  request.log.info({ id: largeObject.id }, "Processing");

  return largeObject;
});
```

## Connection Pooling

Reuse the Bun SQL pool from the [database plugin](database.md#database-as-plugin) instead of opening a pool per request:

```typescript
app.get("/users", async () => {
  return app.sql`SELECT id, email, name FROM users LIMIT 100`;
});
```

## Avoid Blocking the Event Loop

Move CPU-intensive work off the main event loop with Bun's `Worker`. This example runs one task; use a bounded pool or queue for a high-traffic endpoint rather than spawning unlimited workers per request.

```typescript
// compute.ts (called by a handler or job)
export async function computeInWorker(input: string): Promise<string> {
  const worker = new Worker(new URL("./workers/compute.ts", import.meta.url));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);

  try {
    return await new Promise<string>((resolve, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(new Error("Worker timed out")),
        { once: true },
      );
      worker.addEventListener("message", (event) => resolve(event.data), {
        once: true,
      });
      worker.addEventListener(
        "error",
        (event) => reject(event.error ?? new Error(event.message)),
        { once: true },
      );
      worker.postMessage(input);
    });
  } finally {
    clearTimeout(timeout);
    worker.terminate();
  }
}
```

```typescript
// workers/compute.ts
declare const self: Worker;

self.onmessage = (event: MessageEvent<string>) => {
  const result = new Bun.CryptoHasher("sha256")
    .update(event.data)
    .digest("hex");
  self.postMessage(result);
};
```

## Stream Large Responses

Stream large payloads instead of buffering:

```typescript
// GOOD - stream the file as needed
app.get("/large-file", async (request, reply) => {
  const file = Bun.file(new URL("./large-file.json", import.meta.url));
  reply.type("application/json");
  return reply.send(file.stream());
});

// BAD for large files - load and parse the entire file
app.get("/large-file-bad", async () => {
  return Bun.file(new URL("./large-file.json", import.meta.url)).json();
});
```

To stream query results from an async cursor, see [Stream Responses](serialization.md#stream-responses).

## Caching Strategies

Implement caching for expensive operations:

```typescript
import { LRUCache } from "lru-cache";

const cache = new LRUCache<string, unknown>({
  max: 1000,
  ttl: 60000, // 1 minute
});

app.get("/expensive/:id", async (request) => {
  const { id } = request.params;
  const cacheKey = `expensive:${id}`;

  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const result = await expensiveOperation(id);
  cache.set(cacheKey, result);

  return result;
});

// Cache control headers
app.get("/static-data", async (request, reply) => {
  reply.header("Cache-Control", "public, max-age=3600");
  return { data: "static" };
});
```

## Request Coalescing with async-cache-dedupe

Use `async-cache-dedupe` for deduplicating concurrent identical requests and caching:

```typescript
import { createCache } from "async-cache-dedupe";

const cache = createCache({
  ttl: 60, // seconds
  stale: 5, // serve stale while revalidating
  storage: { type: "memory" },
});

cache.define("fetchData", async (id: string) => {
  return db.findById(id);
});

app.get("/data/:id", async (request) => {
  const { id } = request.params;
  // Automatically deduplicates concurrent requests for the same id
  // and caches the result
  return cache.fetchData(id);
});
```

For distributed caching with `async-cache-dedupe`, keep the ioredis client its Redis adapter expects. Use Bun Redis for [direct Redis access](database.md#redis-with-bun-redis), not as an ioredis drop-in.

```typescript
import { createCache } from "async-cache-dedupe";
import Redis from "ioredis";

const redis = new Redis(Bun.env.REDIS_URL ?? "redis://localhost:6379");
app.addHook("onClose", async () => {
  await redis.quit();
});

const cache = createCache({
  ttl: 60,
  storage: { type: "redis", options: { client: redis } },
});
```

## Payload Limits

Set appropriate payload limits:

```typescript
import Fastify from "fastify";

const app = Fastify({
  bodyLimit: 1048576, // 1MB default
});

// Per-route limit for file uploads
app.post(
  "/upload",
  {
    bodyLimit: 10485760, // 10MB for this route
  },
  uploadHandler,
);
```

## Compression

Use compression for responses:

```typescript
import fastifyCompress from "@fastify/compress";

app.register(fastifyCompress, {
  global: true,
  threshold: 1024, // Only compress responses > 1KB
  encodings: ["gzip", "deflate"],
});

// Disable for specific route
app.get(
  "/already-compressed",
  {
    compress: false,
  },
  handler,
);
```

## Connection Timeouts

Configure appropriate timeouts:

```typescript
import Fastify from "fastify";

const app = Fastify({
  connectionTimeout: 30000, // 30 seconds
  keepAliveTimeout: 5000, // 5 seconds
});

// Per-route timeout
app.get(
  "/long-operation",
  {
    config: {
      timeout: 60000, // 60 seconds
    },
  },
  async (request) => {
    return longOperation();
  },
);
```

## Disable Unnecessary Features

Disable features you don't need:

```typescript
import Fastify from "fastify";

const app = Fastify({
  disableRequestLogging: true, // If you don't need request logs
  trustProxy: false, // If not behind proxy
  caseSensitive: true, // Enable for slight performance gain
  ignoreDuplicateSlashes: false,
});
```

## Benchmarking

Use autocannon for load testing:

```bash
# Run the benchmark CLI with Bun
bunx --bun autocannon http://localhost:3000/api/users

# With options
bunx --bun autocannon -c 100 -d 30 -p 10 http://localhost:3000/api/users
# -c: connections
# -d: duration in seconds
# -p: pipelining factor
```

```typescript
// Programmatic benchmarking
import autocannon from "autocannon";

const result = await autocannon({
  url: "http://localhost:3000/api/users",
  connections: 100,
  duration: 30,
  pipelining: 10,
});

console.log(autocannon.printResult(result));
```

## Profiling

Use Bun's built-in CPU profiler rather than a V8-specific profiler. Drive a representative workload, then stop the server to write the profile:

```bash
bun --cpu-prof --cpu-prof-dir=./profiles app.ts
```

Open the resulting `.cpuprofile` in a compatible viewer, or use `--cpu-prof-md` for a text report.

## Memory Management

Monitor RSS and heap usage with Bun's supported `process.memoryUsage()` compatibility API. Use `bun --heap-prof app.ts` to capture a heap profile when investigating growth.

```typescript
// Add health endpoint with memory info
app.get("/health", async () => {
  const memory = process.memoryUsage();
  return {
    status: "ok",
    memory: {
      heapUsed: Math.round(memory.heapUsed / 1024 / 1024) + "MB",
      heapTotal: Math.round(memory.heapTotal / 1024 / 1024) + "MB",
      rss: Math.round(memory.rss / 1024 / 1024) + "MB",
    },
  };
});

// Avoid memory leaks in closures
app.addHook("onRequest", async (request) => {
  // BAD - holding reference to large object
  const largeData = await loadLargeData();
  request.getData = () => largeData;

  // GOOD - load on demand
  request.getData = () => loadLargeData();
});
```
