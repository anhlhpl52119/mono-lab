---
name: postgres-patterns
description: Design, review, and troubleshoot PostgreSQL databases. Use when modeling tables, choosing data types and constraints, writing SQL or migrations, tuning indexes or slow queries, implementing row-level security, or configuring connection pooling and monitoring.
metadata:
  origin: ECC
---

# PostgreSQL Patterns

## Start here

1. Confirm the target PostgreSQL version, existing schema and migration conventions, and available extensions. Do not assume Supabase-specific helpers exist.
2. Identify the data invariants, access paths, and workload before changing the schema or adding indexes. Keep core relations normalized and enforce invariants in the database.
3. Match indexes to actual filters, joins, and sort order. Check existing indexes before adding one, including those created by primary and unique constraints.
4. Check locks, rewrites, and compatibility with the deployed application before changing a populated table. Test with representative data.
5. For performance work, start with query statistics and plans; measure before and after changes. For RLS, test with actual application roles, including attempts to access another tenant's rows.

## Read only what you need

- [Schema design and migrations](references/schema-design.md): types, constraints, indexes, JSONB, partitioning, extensions, and rollout.
- [Queries and operations](references/query-and-operations.md): upserts, pagination, queues, query plans, RLS, pooling, and maintenance.

Based in part on ECC's PostgreSQL Patterns and [Supabase Agent Skills](https://github.com/supabase/agent-skills) (MIT License), with schema guidance consolidated from the former table-design skill.
