# Queries and operations

## Query patterns

### Upsert

```sql
INSERT INTO settings (user_id, key, value)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, key)
DO UPDATE SET value = EXCLUDED.value
WHERE settings.value IS DISTINCT FROM EXCLUDED.value;
```

This assumes an eligible unique index or constraint on `(user_id, key)`. A partial unique index can also be inferred when the conflict target supplies an appropriate predicate. Use `DO NOTHING` if duplicates should be ignored. With the change-only predicate above, unchanged rows are not updated or returned by `RETURNING`.

### Keyset pagination

```sql
SELECT id, created_at, total
FROM orders
WHERE user_id = $1 AND (created_at, id) < ($2, $3)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

Use an index on `(user_id, created_at DESC, id DESC)`, omit the tuple predicate for the first page, and encode both sort values in the cursor. Use stable, non-null sort keys and a unique tie-breaker. This avoids scanning discarded rows for deep pages; it does not give a shared snapshot across requests.

### Concurrent job claiming

```sql
WITH candidate AS (
  SELECT id
  FROM jobs
  WHERE status = 'pending'
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE jobs AS j
SET status = 'processing'
FROM candidate
WHERE j.id = candidate.id
RETURNING j.*;
```

A partial index on `(created_at, id) WHERE status = 'pending'` can help if pending jobs are a small subset. Keep the claim transaction short; commit before external work. Build in retries, idempotency, and reclaiming abandoned jobs. Skipping locked rows is useful for queues but does not guarantee strict FIFO.

## Query diagnosis and maintenance

- Use `pg_stat_statements` if available to prioritize total time, average latency, and call counts. Enabling it can require `shared_preload_libraries` and a restart on self-managed PostgreSQL; use the provider's mechanism on managed services.
- Start with `EXPLAIN`; use `EXPLAIN (ANALYZE, BUFFERS)` on representative data when safe. `ANALYZE` executes the statement, including writes. Compare estimated and actual row counts, filters, loops, I/O, and sorts or hashes that spill before tuning.
- Review indexes against real query shapes, including joins and ordering. For composite FKs, an index that includes a single FK column or includes columns only via `INCLUDE` is not full leading-key coverage.
- Inspect `pg_stat_activity` and `pg_locks` for long transactions or blocking. Check `pg_stat_user_tables` for dead tuples and autovacuum/analyze history. Dead-tuple counts are estimates, not a bloat measurement; avoid disruptive cleanup based only on a fixed threshold.

```sql
SELECT query, calls, total_exec_time, mean_exec_time
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 20;

SELECT relid::regclass AS relation, n_live_tup, n_dead_tup,
       last_vacuum, last_autovacuum, last_autoanalyze
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 20;
```

## Row-level security

- Enable RLS and grant only the needed table and schema privileges. With RLS enabled, applicable policies control visible and writable rows; without an applicable policy, ordinary roles are denied. Use `USING` to filter existing rows and `WITH CHECK` to validate new row values for writes.
- Don't test only as the owner: table owners normally bypass RLS unless `FORCE ROW LEVEL SECURITY` applies, and superusers and roles with `BYPASSRLS` bypass it. Test read, insert, update, and delete as the application role, including negative cases.
- Use a trusted identity source. `auth.uid()` is a Supabase helper, not a built-in PostgreSQL function. In Supabase, for a row-independent identity lookup, `(SELECT auth.uid())` can allow evaluation once per statement. Index policy columns where useful. Elsewhere, use the project's trusted identity mechanism; do not treat client-controlled session settings as proof of identity.
- Example below assumes Supabase, a UUID owner column on `public.documents`, and separately configured grants. It allows authenticated users to read their own documents and does not grant write access.

```sql
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY documents_read_own ON public.documents
  FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));
```

## Pooling and configuration

- Budget database connections across replicas of the application, workers, migration jobs, and operational clients. Size pools from measured concurrency and connection limits; do not raise `max_connections` by default to fix queueing. Consider transaction pooling only after checking features that need session affinity, including session state and prepared-statement support in the deployed pooler.
- Scope `statement_timeout`, `lock_timeout`, and `idle_in_transaction_session_timeout` to the application or operation and coordinate them with upstream timeouts. Give migrations and long-running jobs separate budgets.
- Treat `work_mem` as a per-operation budget that can multiply across operations, concurrent sessions, and parallel workers. Tune it against measured spills and memory pressure, not a blanket server-wide value.
- Grant schema and table privileges to explicit roles and audit inherited grants. Review the existing privileges of the `public` schema before changing them. Avoid unconditional `ALTER SYSTEM` or privilege revocations in application migrations; follow deployment configuration and confirm whether each change needs a reload or a restart.

See PostgreSQL's [INSERT](https://www.postgresql.org/docs/18/sql-insert.html), [row security](https://www.postgresql.org/docs/18/ddl-rowsecurity.html), and [pg_stat_statements](https://www.postgresql.org/docs/18/pgstatstatements.html) references.
