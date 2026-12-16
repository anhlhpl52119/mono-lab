## Monorepo

This project is a monorepo managed by Turborepo.

- Read the `turborepo` skill before working with the monorepo.
- Leverage the CLI commands documented in the skill to discover workspaces, inspect tasks, and execute commands.
- Prefer scoped commands over running tasks across the entire monorepo.
- Run monorepo-level commands from the repository root.

## Apps directories

run `turbo ls` for details

- `apps/web`: present for Front end (FE)
- `apps/api`: present for Back end: (BE or API)

## Workflows

For implementation requests, the main session brainstorms, plans, and coordinates; it does not implement.

**For Simple task:**

- Leverage the skills, load relevant skills and follow `AGENTS.md` under `apps/` then Implement and verify directly in the current session.

**For complex task:**

1.  Read each affected app's `AGENTS.md` under `apps/` if present, and load relevant skills. Resolve blocking decisions before dispatch.
2.  Prepare a self-contained spec: goal, edit scope, app guidance, implementation steps, and acceptance checks. For FE/BE changes, include the API contract and sequencing.
3.  Use `orchestration` to dispatch an Orca worker in a separate session. The worker implements and verifies without redispatching, then uses `worker_done` to report changes, check results, and blockers to the main session. The main session summarizes the outcome for the user.
