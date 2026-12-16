import { vueTsConfigs, withVueTs } from '@vue/eslint-config-typescript';
import pluginVue from 'eslint-plugin-vue';
import { globalIgnores } from 'eslint/config';

import blankLineAfterEarlyReturn from './tooling/eslint/blank-line-after-early-return.mjs';

export default withVueTs(
  { rootDir: import.meta.dirname },
  globalIgnores([
    '.agents/**',
    '**/dist/**',
    '**/dist-ssr/**',
    '**/build/**',
    '**/coverage/**',
    'apps/api/src/database/db.d.ts',
    'apps/web/src/lib/api/schema.d.ts',
  ]),
  {
    name: 'mono-lab/typescript-and-vue',
    files: ['**/*.{ts,mts,cts,tsx,vue}'],
    extends: [vueTsConfigs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  pluginVue.configs['flat/essential'],
  {
    name: 'mono-lab/api-typed-lint',
    files: ['apps/api/**/*.{ts,mts,cts,tsx}'],
    plugins: {
      'mono-lab': { rules: { 'blank-line-after-early-return': blankLineAfterEarlyReturn } },
    },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      'mono-lab/blank-line-after-early-return': 'error',
      '@typescript-eslint/no-floating-promises': [
        'error',
        {
          // The test runner tracks registered suites and tests and reports their failures.
          allowForKnownSafeCalls: [
            { from: 'package', package: 'node:test', name: ['describe', 'it'] },
          ],
        },
      ],
    },
  },
  {
    name: 'mono-lab/api-schema-namespaces',
    files: ['apps/api/src/domain/*/schema.ts'],
    // Preserve the exported Data/RouteSchema grouping consumed by routes and schema registration.
    rules: { '@typescript-eslint/no-namespace': 'off' },
  },
  {
    name: 'mono-lab/api-query-helpers',
    files: ['apps/api/src/database/helpers.ts'],
    // Existing helpers erase table types to operate on dynamic column names across queries.
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // Keep the component names used by the shadcn-vue registry.
    name: 'mono-lab/shadcn-vue-component-names',
    files: ['apps/web/src/components/ui/**/*.vue'],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
);
