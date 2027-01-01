import js from '@eslint/js';
import eslintReact from '@eslint-react/eslint-plugin';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const SRC = path.join(import.meta.dirname, 'src');
const NEW_CODE = ['src/**/*.{ts,tsx}'];
const NODE_CODE = ['vite.config.ts', 'playwright.config.ts', 'e2e/**/*.ts'];

const NO_STYLE_PROP = {
  selector: "JSXAttribute[name.name='style']",
  message: 'Style with the sx prop and the theme, not with style.',
};
const NETWORK_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
  name,
  message: 'Use the query hooks of a feature, only src/api talks to the network.',
}));
const IMPORT_WITH_ALIAS = {
  group: ['app/*', 'shared/*', 'pages/*', 'widgets/*', 'features/*', 'entities/*'],
  message: 'Import with @/.',
};
// Ordered from the top layer down because layerZones relies on it (see Layers in STYLEGUIDE.md)
const LAYERS = ['app', 'pages', 'widgets', 'features', 'entities', 'shared', 'api'];
const SLICED_LAYERS = ['pages', 'widgets', 'features', 'entities'];
const sliceDirectories = (layer) =>
  readdirSync(path.join(SRC, layer), { withFileTypes: true }).filter((entry) => entry.isDirectory());

const layerZones = LAYERS.slice(1).map((layer, index) => ({
  target: `./src/${layer}`,
  from: LAYERS.slice(0, index + 1).map((above) => `./src/${above}`),
  message: `A module in ${layer} only imports from the layers below it.`,
}));
const sliceZones = SLICED_LAYERS.flatMap((layer) =>
  sliceDirectories(layer).map(({ name }) => ({
    target: `./src/${layer}/${name}`,
    from: `./src/${layer}`,
    except: [`./${name}`],
    message: `A slice of ${layer} does not import another slice of ${layer}.`,
  })),
);
const NO_COLOUR = {
  selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$|^rgba?\\(/]',
  message: 'Colours come from src/shared/theme/tokens.ts.',
};

export default defineConfig([
  globalIgnores(['build/', 'e2e/results/', 'src/api/schema.d.ts']),

  {
    files: NEW_CODE,
    extends: [
      js.configs.recommended,
      tseslint.configs.strict,
      eslintReact.configs['recommended-typescript'],
      reactHooks.configs.flat['recommended-latest'],
      jsxA11y.configs.recommended,
      importX.flatConfigs.recommended,
      importX.flatConfigs.typescript,
    ],
    languageOptions: { globals: globals.browser },
    settings: { 'import-x/resolver-next': [createTypeScriptImportResolver()] },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'variable', format: ['camelCase', 'PascalCase', 'UPPER_CASE'] },
        { selector: 'function', format: ['camelCase', 'PascalCase'] },
        { selector: 'typeLike', format: ['PascalCase'] },
        // The snake_case fields of the API keep their name
        { selector: 'variable', modifiers: ['destructured'], format: null },
      ],
      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          pathGroups: [{ pattern: '@/**', group: 'internal' }],
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-restricted-imports': ['error', { patterns: [IMPORT_WITH_ALIAS] }],
      'no-restricted-globals': ['error', ...NETWORK_GLOBALS],
      'no-restricted-syntax': ['error', NO_STYLE_PROP, NO_COLOUR],
    },
  },
  {
    files: NEW_CODE,
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'import-x/no-restricted-paths': [
        'error',
        { basePath: import.meta.dirname, zones: [...layerZones, ...sliceZones] },
      ],
    },
  },
  {
    // Constants that Vite defines keep the __NAME__ form
    files: ['src/globals.d.ts'],
    rules: { '@typescript-eslint/naming-convention': 'off' },
  },
  {
    files: ['src/shared/theme/tokens.ts'],
    rules: { 'no-restricted-syntax': ['error', NO_STYLE_PROP] },
  },
  {
    files: ['src/api/**'],
    rules: { 'no-restricted-globals': 'off' },
  },
  { ...prettier, files: NEW_CODE },

  {
    files: NODE_CODE,
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
  },
]);
