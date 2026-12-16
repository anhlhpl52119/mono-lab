---
name: database
description: Database integration with Fastify using Bun SQL and Redis
metadata:
  tags: database, postgres, mysql, mongodb, redis, sql
---

# Database Integration

## Choose a Client

Prefer `Bun.SQL` for new PostgreSQL/MySQL integrations and `Bun.RedisClient` for direct Redis access. Keep your framework's database abstraction when it already owns the connections; this repository's API uses Kysely with its PostgreSQL dialect and a PostgreSQL-backed cache. Native clients are not drop-in replacements for those interfaces.

## PostgreSQL with Bun SQL

The configuration plugin should validate the connection URL at startup. Use tagged templates to bind values instead of interpolating into SQL strings:

```typescript
const db = app.sql; // Pool from the Fastify plugin below

app.get("/users", async () => {
  return db`SELECT id, email, name FROM users ORDER BY id LIMIT 100`;
});

app.get<{ Params: { id: string } }>("/users/:id", async (request, reply) => {
  const [user] =
    await db`SELECT id, email, name FROM users WHERE id = ${request.params.id}`;
  return user ?? reply.code(404).send({ error: "User not found" });
});

app.post<{ Body: { email: string; name: string } }>(
  "/users",
  async (request, reply) => {
    const { email, name } = request.body; // Validate these fields with a route schema
    const id = Bun.randomUUIDv7();

    const user = await db.begin(async (tx) => {
      const [created] = await tx`
      INSERT INTO users (id, email, name) VALUES (${id}, ${email}, ${name})
      RETURNING id, email, name
    `;
      await tx`INSERT INTO audit_log (user_id, action) VALUES (${id}, 'user_created')`;
      return created;
    });

    return reply.code(201).send(user);
  },
);
```

Use the transaction client (`tx`) for every query in the callback. Bun commits if the callback succeeds and rolls back if it throws.

## MySQL with Bun SQL

```typescript
const url = Bun.env.MYSQL_URL;
if (!url) throw new Error("MYSQL_URL is required");

const mysql = new Bun.SQL({ adapter: "mysql", url });
app.addHook("onClose", async () => {
  await mysql.close();
});

app.get("/users", async () => {
  return mysql`SELECT id, email, name FROM users LIMIT 100`;
});
```

## MongoDB with @fastify/mongodb

Bun SQL does not support MongoDB. Use a MongoDB driver or the Fastify adapter:

```typescript
import Fastify from "fastify";
import fastifyMongo from "@fastify/mongodb";

const app = Fastify({ logger: true });

app.register(fastifyMongo, {
  url: Bun.env.MONGODB_URL,
});

app.get("/users", async (request) => {
  const users = await app.mongo.db.collection("users").find({}).toArray();
  return users;
});

app.get("/users/:id", async (request) => {
  const { id } = request.params;
  const user = await app.mongo.db
    .collection("users")
    .findOne({ _id: new app.mongo.ObjectId(id) });
  return user;
});

app.post("/users", async (request) => {
  const result = await app.mongo.db.collection("users").insertOne(request.body);
  return { id: result.insertedId };
});
```

## Redis with Bun Redis

```typescript
const url = Bun.env.REDIS_URL;
if (!url) throw new Error("REDIS_URL is required");

const redis = new Bun.RedisClient(url);
app.addHook("onClose", async () => {
  redis.close();
});

app.get<{ Params: { key: string } }>("/data/:key", async (request) => {
  const key = `cache:${request.params.key}`;
  const cached = await redis.get(key);
  if (cached !== null) return JSON.parse(cached);

  const data = await fetchFromDatabase(request.params.key);
  await redis.set(key, JSON.stringify(data), "EX", 300);
  return data;
});
```

Use `Bun.redis` when the default client and its environment-based configuration are sufficient. For Fastify/plugin options that require a different Redis client interface, use the specified client or an adapter.

## Database as Plugin

Register one Bun SQL pool and close it with Fastify:

```typescript
// plugins/database.ts
import { SQL } from "bun";
import fp from "fastify-plugin";

declare module "fastify" {
  interface FastifyInstance {
    sql: SQL;
    checkDatabaseHealth: () => Promise<boolean>;
  }
}

export default fp<{ databaseUrl: string }>(
  async function databasePlugin(fastify, { databaseUrl }) {
    const sql = new SQL(databaseUrl, {
      max: 20,
      idleTimeout: 30, // seconds
      connectionTimeout: 5, // seconds
    });

    fastify.decorate("sql", sql);
    fastify.addHook("onClose", async () => {
      await sql.close();
    });
    fastify.decorate("checkDatabaseHealth", async () => {
      try {
        await sql`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    });
  },
  { name: "database" },
);

// Register with { databaseUrl: app.config.DATABASE_URL } after config is ready.
```

## Repository Pattern

Abstract database access with repositories:

```typescript
// repositories/user.repository.ts
import type { FastifyInstance } from "fastify";

export interface User {
  id: string;
  email: string;
  name: string;
}

export function createUserRepository(app: FastifyInstance) {
  return {
    async findById(id: string): Promise<User | null> {
      const [user] = await app.sql<
        User[]
      >`SELECT id, email, name FROM users WHERE id = ${id}`;
      return user ?? null;
    },

    async findByEmail(email: string): Promise<User | null> {
      const [user] = await app.sql<
        User[]
      >`SELECT id, email, name FROM users WHERE email = ${email}`;
      return user ?? null;
    },

    async create(data: Omit<User, "id">): Promise<User> {
      const [user] = await app.sql<User[]>`
        INSERT INTO users (id, email, name)
        VALUES (${Bun.randomUUIDv7()}, ${data.email}, ${data.name})
        RETURNING id, email, name
      `;
      if (!user) throw new Error("Insert returned no user");
      return user;
    },

    async update(
      id: string,
      patch: Partial<Pick<User, "email" | "name">>,
    ): Promise<User | null> {
      const [user] = await app.sql<User[]>`
        UPDATE users
        SET email = COALESCE(${patch.email ?? null}, email),
            name = COALESCE(${patch.name ?? null}, name)
        WHERE id = ${id}
        RETURNING id, email, name
      `;
      return user ?? null;
    },

    async delete(id: string): Promise<boolean> {
      const result = await app.sql`DELETE FROM users WHERE id = ${id}`;
      return result.count > 0;
    },
  };
}

// Usage in plugin
import fp from "fastify-plugin";
import { createUserRepository } from "./repositories/user.repository.ts";

export default fp(
  async function repositoriesPlugin(fastify) {
    fastify.decorate("repositories", {
      users: createUserRepository(fastify),
    });
  },
  {
    name: "repositories",
    dependencies: ["database"],
  },
);
```

## Testing with Database

Use a separate test database and pass the transaction client to the app factory. The factory must route all queries through that client and must not close it (the test pool owns it). Apply migrations before running the tests.

```typescript
import { afterAll, expect, test } from "bun:test";
import { buildApp } from "./app.ts";

const url = Bun.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is required");

const pool = new Bun.SQL(url);
afterAll(async () => {
  await pool.close();
});

test("creates a user", async () => {
  const rollback = new Error("Roll back this test");

  try {
    await pool.begin(async (tx) => {
      const app = await buildApp({ sql: tx });

      try {
        const response = await app.inject({
          method: "POST",
          url: "/users",
          payload: { email: "test@example.com", name: "Test" },
        });
        expect(response.statusCode).toBe(201);
      } finally {
        await app.close();
      }

      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
});
```

Size `max` across all API replicas so their combined connection budgets fit the database. Reserve capacity for migrations and administration.
