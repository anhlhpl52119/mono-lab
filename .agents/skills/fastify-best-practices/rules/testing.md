---
name: testing
description: Testing Fastify applications with inject()
metadata:
  tags: testing, inject, bun-test, integration, unit
---

# Testing Fastify Applications

## Using inject() for Request Testing

Use Bun's test runner with Fastify's `inject()`: no listener or network is required. This example assumes an app factory that registers routes without calling `listen()`:

```typescript
import { describe, it, beforeAll, afterAll, expect } from "bun:test";
import { buildApp } from "./app.ts";

describe("User API", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("should return users list", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/users",
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe(
      "application/json; charset=utf-8",
    );

    const body = response.json();
    expect(body.users).toBeArray();
  });

  it("should create a user", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "John Doe",
        email: "john@example.com",
      },
    });

    expect(response.statusCode).toBe(201);

    const body = response.json();
    expect(body.name).toBe("John Doe");
    expect(body.id).toBeTruthy();
  });
});
```

## Testing with Headers and Authentication

Test authenticated endpoints:

```typescript
describe("Protected Routes", () => {
  let app;
  let authToken;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    // Get auth token
    const loginResponse = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: {
        email: "test@example.com",
        password: "password123",
      },
    });

    authToken = loginResponse.json().token;
  });

  afterAll(async () => {
    await app.close();
  });

  it("should reject unauthenticated requests", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/profile",
    });

    expect(response.statusCode).toBe(401);
  });

  it("should return profile for authenticated user", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/profile",
      headers: {
        authorization: `Bearer ${authToken}`,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().email).toBe("test@example.com");
  });
});
```

## Testing Query Parameters

Test routes with query strings:

```typescript
it("should filter users by status", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/users",
    query: {
      status: "active",
      page: "1",
      limit: "10",
    },
  });

  expect(response.statusCode).toBe(200);
  const body = response.json();
  expect(body.users.every((u) => u.status === "active")).toBeTruthy();
});

// Or use URL with query string
it("should search users", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/users?q=john&sort=name",
  });

  expect(response.statusCode).toBe(200);
});
```

## Testing URL Parameters

Test routes with path parameters:

```typescript
it("should return user by id", async () => {
  const userId = "user-123";

  const response = await app.inject({
    method: "GET",
    url: `/users/${userId}`,
  });

  expect(response.statusCode).toBe(200);
  expect(response.json().id).toBe(userId);
});

it("should return 404 for non-existent user", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/users/non-existent",
  });

  expect(response.statusCode).toBe(404);
});
```

## Testing Validation Errors

Test schema validation:

```typescript
describe("Validation", () => {
  it("should reject invalid email", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "John",
        email: "not-an-email",
      },
    });

    expect(response.statusCode).toBe(400);
    const body = response.json();
    expect(body.message).toContain("email");
  });

  it("should reject missing required fields", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/users",
      payload: {
        name: "John",
        // missing email
      },
    });

    expect(response.statusCode).toBe(400);
  });

  it("should coerce query parameters", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/items?limit=10&active=true",
    });

    expect(response.statusCode).toBe(200);
    // limit is coerced to number, active to boolean
  });
});
```

## Testing File Uploads

Use Bun's built-in `FormData` and `Bun.file()`. Serialize with `Response` to obtain the multipart boundary, then use `Buffer` at the `inject()` boundary (it does not accept a Web `FormData` body).

```typescript
it("should upload file", async () => {
  const form = new FormData();
  form.append(
    "file",
    Bun.file(new URL("./fixtures/test.pdf", import.meta.url)),
    "test.pdf",
  );
  form.append("name", "test-document");

  const body = new Response(form);
  const contentType = body.headers.get("content-type");
  if (!contentType) throw new Error("Expected multipart content type");

  const response = await app.inject({
    method: "POST",
    url: "/upload",
    headers: { "content-type": contentType },
    payload: Buffer.from(await body.arrayBuffer()),
  });

  expect(response.statusCode).toBe(200);
  expect(response.json().filename).toBe("test.pdf");
});
```

## Testing Streams

Test streaming responses:

```typescript
it("should stream large file", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/files/large-file",
  });

  expect(response.statusCode).toBe(200);
  expect(response.rawPayload.length > 0).toBeTruthy();
});
```

## Mocking Dependencies

Mock external services and databases:

```typescript
import { describe, it, beforeAll, afterAll, expect, mock } from "bun:test";
import Fastify from "fastify";

describe("User Service", () => {
  let app: ReturnType<typeof Fastify>;
  const mockDb = {
    users: {
      findAll: mock(async () => [
        { id: "1", name: "User 1" },
        { id: "2", name: "User 2" },
      ]),
    },
  };

  beforeAll(async () => {
    app = Fastify();
    app.decorate("db", mockDb);
    app.register(import("./routes/users.ts"));
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("should call findAll", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/users",
    });

    expect(response.statusCode).toBe(200);
    expect(mockDb.users.findAll).toHaveBeenCalledTimes(1);
  });
});
```

## Testing Plugins in Isolation

Test plugins independently:

```typescript
import { describe, it, beforeAll, afterAll, expect } from "bun:test";
import Fastify from "fastify";
import cachePlugin from "./plugins/cache.ts";

describe("Cache Plugin", () => {
  let app;

  beforeAll(async () => {
    app = Fastify();
    app.register(cachePlugin, { ttl: 1000 });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("should decorate fastify with cache", () => {
    expect(app.hasDecorator("cache")).toBeTruthy();
    expect(typeof app.cache.get).toBe("function");
    expect(typeof app.cache.set).toBe("function");
  });

  it("should cache and retrieve values", () => {
    app.cache.set("key", "value");
    expect(app.cache.get("key")).toBe("value");
  });
});
```

## Testing Hooks

Test hook behavior:

```typescript
describe("Hooks", () => {
  it("should add request id header", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("should log request timing", async () => {
    const logs = [];
    const app = Fastify({
      logger: {
        level: "info",
        stream: {
          write: (msg) => logs.push(JSON.parse(msg)),
        },
      },
    });

    app.register(import("./app.ts"));
    await app.ready();

    await app.inject({ method: "GET", url: "/health" });

    const responseLog = logs.find((l) => l.msg?.includes("completed"));
    expect(responseLog).toBeTruthy();
    expect(responseLog.responseTime).toBeTruthy();

    await app.close();
  });
});
```

## Test Factory Pattern

Create a reusable test app builder:

```typescript
// test/helper.ts
import Fastify from "fastify";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "bun:test";

interface TestContext {
  app: FastifyInstance;
  inject: FastifyInstance["inject"];
}

export async function buildTestApp(options = {}): Promise<TestContext> {
  const app = Fastify({
    logger: false, // Disable logging in tests
    ...options,
  });

  const testDatabaseUrl = Bun.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) throw new Error("TEST_DATABASE_URL is required");

  // Register plugins
  app.register(import("../src/plugins/database.ts"), {
    databaseUrl: testDatabaseUrl,
  });
  app.register(import("../src/routes/index.ts"));

  await app.ready();

  return {
    app,
    inject: app.inject.bind(app),
  };
}

// Usage in tests
describe("API Tests", () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await buildTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it("should work", async () => {
    const response = await ctx.inject({
      method: "GET",
      url: "/health",
    });
    expect(response.statusCode).toBe(200);
  });
});
```

## Database Testing with Transactions

Use one transaction per test and inject that same transaction into the app. Opening a transaction on a different connection does not roll back writes made by route handlers. See [Testing with Database](database.md#testing-with-database) for a Bun SQL example.

## Parallel Test Execution

Bun runs tests sequentially by default. Use `test.concurrent` only for isolated tests. Give each concurrent test its own app and data, or keep suites that share mutable state sequential.

```typescript
import Fastify from "fastify";
import { expect, test } from "bun:test";

for (const path of ["/users/health", "/posts/health"]) {
  test.concurrent(`serves ${path}`, async () => {
    const app = Fastify();
    app.get(path, async () => ({ status: "ok" }));

    try {
      expect((await app.inject(path)).statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
}
```

## Running Tests

```bash
# Run all tests (including TypeScript)
bun test

# Run tests under a directory or run a specific file
bun test ./src/routes
bun test ./src/routes/users.test.ts

# Coverage and watch mode
bun test --coverage
bun test --watch
```
