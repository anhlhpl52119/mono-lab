# Mono Lab

## Code quality

From the repository root after `bun install --frozen-lockfile`:

- `bun run lint`: check both apps with ESLint without writing files.
- `bun run lint:fix`: apply ESLint autofixes.
- `bun run format:check`: check formatting without writing files.
- `bun run format`: format the repo with Oxfmt.
- `bun run type-check`: run both apps' TypeScript checks.

To scope lint or format to one app, pass its path from the root, for example `bun run lint apps/web`
or `bun run format:check apps/api`. The root TypeScript version supports ESLint's type-aware parser;
the API and web type-check commands are unchanged.

Open the **repository root** in VS Code and install the recommended extensions. On an explicit save,
Oxfmt formats the file and ESLint applies available autofixes. Vue - Official provides Vue language
support; Oxc's linter is disabled.

Oxfmt uses the Tailwind v4 theme in `apps/web/src/style.css` to sort classes in Vue `class` bindings
and in `cn`, `clsx`, and `cva` calls. Additional attribute names are exact matches: for example,
`trigger-class`, `:trigger-class`, and `v-bind:trigger-class` are listed in the root config, as are the
corresponding `content-class` forms. Class sorting changes the values, not the order of attributes.
