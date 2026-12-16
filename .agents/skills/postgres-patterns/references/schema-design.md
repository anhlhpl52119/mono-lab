# Schema design and migrations

## Modeling and types

- Use unquoted `snake_case` identifiers. Start normalized; denormalize only for a measured access pattern, with an explicit plan to keep copies consistent.
- Give entity tables a primary key. Use `bigint GENERATED ALWAYS AS IDENTITY` for database-assigned surrogate IDs; sequence gaps are normal. Use UUIDs for independently generated or opaque identifiers: `uuidv7()` on PostgreSQL 18+ when time ordering is useful, or `gen_random_uuid()` for random IDs. UUIDs are not access controls. Event or log tables can omit a PK if they do not need row identity, deduplication, or references.
- Use `text` for strings and `bytea` for binary data. Add a length check only when the domain requires it. For case-insensitive equality or uniqueness, consider a `lower(col)` expression index, `citext`, or an ICU nondeterministic collation, depending on the required language behavior.
- Use `timestamptz` for instants, `date` for calendar dates, `interval` for durations, and `timestamp` only for deliberately zone-free local times. `now()` is fixed at transaction start; `clock_timestamp()` gives wall-clock time.
- Use `numeric(p,s)` for exact decimal amounts, with precision and scale chosen for the domain; avoid floating point for money. Use `double precision` for approximate arithmetic and size integers to their domain. Use `boolean NOT NULL` unless an unknown value is meaningful.
- Use an enum for a stable closed set; use a lookup table or `text` with a check for values that evolve. Use junction tables for relations, not arrays. Arrays work for genuinely array-shaped attributes; GIN supports containment and overlap.
- Prefer native types where useful: ranges with consistent bounds (usually `[)`) and GiST indexes; `inet`/`cidr` for networks; `tsvector`/`tsquery` with GIN for text search. Use the same explicit text search configuration in the index and query. Domains can centralize scalar validation; composite types can represent grouped values.
- For derived values, consider generated columns with an immutable expression. `STORED` persists the value; PostgreSQL 18+ also supports `VIRTUAL`, computed on read, with additional expression restrictions.

## Constraints

- Add `NOT NULL` where required and defaults only where omission has a well-defined meaning. `CHECK (amount > 0)` permits NULL; add `NOT NULL` if NULL is invalid.
- Primary keys and unique constraints create indexes automatically. `UNIQUE` allows multiple NULLs by default; use `UNIQUE NULLS NOT DISTINCT (col)` on PostgreSQL 15+ only when NULL must count as a duplicate.
- Choose foreign-key actions to match lifecycle semantics. PostgreSQL does not create an index on the referencing side. Check for an existing usable index with the FK columns leading; add one when needed for joins or parent deletes and key updates. Use deferrable constraints only when checks really need to wait until transaction end.
- Use exclusion constraints for cross-row overlap rules, e.g. `EXCLUDE USING gist (room_id WITH =, booking_period WITH &&)` for bookings. Scalar types such as `bigint` may need the `btree_gist` extension.

## Indexes

| Access pattern                                            | Starting point                                     |
| --------------------------------------------------------- | -------------------------------------------------- |
| Equality, ranges, ordering                                | B-tree                                             |
| Equality on one column, then range or ordering on another | Composite B-tree, e.g. `(user_id, created_at)`     |
| Hot subset                                                | Partial index; the query must imply its predicate  |
| Computed search key                                       | Expression index; query with a matching expression |
| JSONB, array containment, full-text search                | GIN with the appropriate operator class            |
| Range overlap, geometry, exclusion constraints            | GiST with the appropriate operator class           |
| Very large table with physical correlation                | BRIN, e.g. on time for mostly time-ordered inserts |

- For composite B-trees, choose the leading keys based on the queries that must use the index, not a blanket “most selective first” rule. Leading equalities followed by the first range key generally narrow the scan most. PostgreSQL 18 can sometimes use skip scan without a constraint on the leading column; verify the plan.
- Use `INCLUDE` for small non-key columns when it can enable a useful index-only scan. Heap visibility can still require heap reads.
- Verify that partial indexes work with the actual query and plan; generic prepared plans with parameterized predicates may not imply a fixed index predicate. Each extra index consumes storage and adds write overhead.

## JSONB and extensions

- Keep join keys and core invariants in relational columns. Use `jsonb` for variable-shaped attributes and validate expected shapes, e.g. `CHECK (jsonb_typeof(attrs) = 'object')`. Use `json` instead when the original text representation, key order, or duplicate object keys must be preserved.
- Default GIN `jsonb_ops` supports containment (`@>`), key existence (`?`, `?|`, `?&`), and supported JSONPath queries (`@?`, `@@`). `jsonb_path_ops` supports containment and supported JSONPath queries, but not key existence; benchmark it when those operators match the workload.
- For frequent scalar equality or range queries, use a B-tree expression index or a typed generated column. Validate existing and incoming values before casting JSON scalars to a narrower type.
- Add extensions only when needed and supported by the deployment: `pg_trgm` for similarity and substring search, PostGIS for geospatial queries, pgvector for embeddings, TimescaleDB for time-series features, and pgAudit for audit logging. Check provider and version requirements before changing migrations.

## Table layout and write-heavy workloads

- Prefer regular logged tables. Use temporary tables for session-local work; use unlogged tables only for rebuildable data, since they are truncated after a crash and not replicated to standbys.
- Use declarative partitioning for demonstrated pruning or maintenance needs, not a fixed row-count threshold. Choose range (often time), list (discrete groups), or hash based on access and retention. Check pruning in plans and automate partition creation and retention.
- On a declaratively partitioned table, a parent PK or UNIQUE constraint must include all partition-key columns, and that key cannot contain expressions for such constraints. Current PostgreSQL supports foreign keys from and to partitioned tables; check target-version restrictions instead of replacing them with triggers.
- For frequent updates, MVCC creates dead row versions. Investigate autovacuum and HOT update rates before tuning fillfactor, reducing writes to indexed columns, or separating hot and cold columns. Do not rely on heap row order; `CLUSTER` is not maintained, and results need `ORDER BY` for a guaranteed order.
- For bulk inserts, prefer `COPY` or batched `INSERT`. On a dedicated staging table or during a planned maintenance window, consider building secondary indexes after loading. Do not drop integrity indexes on a live table as a generic optimization.

## Safe schema evolution

- Inspect locks, scans, rewrites, table size, replication impact, and compatibility with old application versions. For risky changes, expand, backfill in batches, validate, cut over, then remove obsolete fields in a later deploy.
- On PostgreSQL 11+, adding a column with a non-volatile default (including `now()`) normally avoids a table rewrite. A volatile default such as `clock_timestamp()` can rewrite the table. Existing rows get the value evaluated at the ALTER for a non-volatile default, not their historical creation time. Avoiding a rewrite does not eliminate locking.
- Consider `NOT VALID` followed by `VALIDATE CONSTRAINT` for eligible foreign-key and check constraints. Verify lock impact for each command and avoid unchecked `CASCADE` when removing dependencies.
- Most DDL is transactional. `CREATE INDEX CONCURRENTLY` allows writes but cannot run inside a transaction block; adapt the migration runner and inspect for an invalid index if the build fails. On partitioned tables, concurrent builds can be done on leaves before attaching them to the parent index.
- `CREATE OR REPLACE FUNCTION` with different argument types creates a different signature instead of replacing the old function; plan explicit removal of obsolete signatures.

## Example

```sql
CREATE TABLE users (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_ci_idx ON users (lower(email));

CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  total numeric(10,2) NOT NULL CHECK (total > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_user_created_idx ON orders (user_id, created_at DESC, id DESC);

CREATE TABLE profiles (
  user_id bigint PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  attrs jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(attrs) = 'object'),
  theme text GENERATED ALWAYS AS (attrs->>'theme') STORED
);
```

See PostgreSQL's [partitioning](https://www.postgresql.org/docs/18/ddl-partitioning.html), [multicolumn indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html), and [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) references. Select the deployed major version in the docs when checking compatibility.
