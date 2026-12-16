# Convention

- Do not use `<style>` blocks in `.vue` files. Use Tailwind utility classes instead.
- Use existing shadcn-vue semantic color tokens from [`src/style.css`](src/style.css), such as `bg-background`, `text-foreground`, and `border-border`. Do not hard-code colors.
- Check VueUse first and prefer its composables over equivalent custom logic.
- Use VueUse’s `whenever` whenever it can replace a `watch` with a nested `if`.
- Use `nanoid` to generate IDs where unique IDs are needed.

## Development CLI

- From the repository root, run `bun run --cwd apps/web dev` to start Vite with the checked-in types.
- Regenerate API types when the backend contract changes, use `bun run -cwd apps/web api:generate`

## Terminology

Use [GLOSSARY.md](./GLOSSARY.md) as the source of truth
for project-specific terminology.
