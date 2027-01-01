import eslintReact from '@eslint-react/eslint-plugin';
import vitestPlugin from '@vitest/eslint-plugin';
import prettierConfig from 'eslint-config-prettier';
import accessibility from 'eslint-plugin-jsx-a11y-x';
import prettierPlugin from 'eslint-plugin-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const paddingLines = [
  'error',
  { blankLine: 'always', prev: '*', next: 'block-like' },
  { blankLine: 'always', prev: 'block-like', next: '*' },
  { blankLine: 'always', prev: '*', next: 'return' },
];

/** Raises every rule in a preset that is a warning to an error. */
const asErrors = (rules) =>
  Object.fromEntries(
    Object.entries(rules).map(([name, setting]) => [
      name,
      Array.isArray(setting)
        ? ['error', ...setting.slice(1)]
        : setting === 'off'
          ? 'off'
          : 'error',
    ]),
  );

// eslint-plugin-react-hooks (the React team's, backed by the React Compiler) is
// the authority on hooks, so @eslint-react's copies of those rules are off.
const duplicatedHookRules = Object.fromEntries(
  Object.keys(
    eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'].rules,
  ).map((name) => [name.replace('react-hooks/', '@eslint-react/'), 'off']),
);

const reactStrict = eslintReact.configs['strict-type-checked'];

/**
 * Keeps data flowing one way: model → storage → services → hooks (reads) and
 * actions (writes) → components → app (screens). See AGENTS.md > Data flow.
 */
const layer = (name, forbidden, message) => ({
  files: [`apps/mobile/src/${name}/**/*.{ts,tsx}`],
  ignores: ['**/*.test.ts'],
  rules: {
    'no-restricted-imports': 'off',
    '@typescript-eslint/no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: forbidden.flatMap((other) => [
              `@/${other}/*`,
              `**/../${other}/*`,
            ]),
            message: `${message} See AGENTS.md > Data flow.`,
          },
        ],
      },
    ],
  },
});

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/.expo/**',
      '**/.wrangler/**',
      'apps/mobile/ios/**',
      'apps/mobile/android/**',
      '**/worker-configuration.d.ts',
      '**/expo-env.d.ts',
      '**/routeTree.gen.ts',
      '**/.claude/**',
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  prettierConfig,
  {
    // Hermes, the phone's JavaScript engine, lacks these. Node has them, so tests
    // pass and the app crashes.
    files: ['apps/mobile/src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        ...['toSorted', 'toReversed', 'toSpliced'].map((property) => ({
          property,
          message: 'Hermes does not have this. Copy the array, then change it.',
        })),
      ],
    },
  },
  {
    files: ['**/*.{js,mjs}'],
    plugins: { prettier: prettierPlugin },
    rules: {
      'prettier/prettier': 'error',
      'padding-line-between-statements': paddingLines,
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      prettier: prettierPlugin,
    },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      ...Object.assign(
        {},
        ...tseslint.configs.strictTypeChecked.map(({ rules }) => rules ?? {}),
      ),
      'prettier/prettier': 'error',
      'padding-line-between-statements': paddingLines,
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          minimumDescriptionLength: 10,
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-require-imports': [
        'error',
        { allow: ['\\.(jpg|png|pbf|bin|pmtiles|wav)$'] },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
    },
  },
  {
    // Every React rule is an error, including exhaustive-deps. Disable one
    // inline only with a comment saying why.
    files: [
      'apps/{mobile,web,site,api}/src/**/*.{ts,tsx}',
      'apps/api/e2e/*.tsx',
      'packages/ui/src/**/*.{ts,tsx}',
    ],
    plugins: { ...reactStrict.plugins, 'react-hooks': reactHooks },
    settings: reactStrict.settings,
    rules: {
      ...asErrors(reactStrict.rules),
      ...duplicatedHookRules,
      ...asErrors(reactHooks.configs['recommended-latest'].rules),
    },
  },
  {
    // Everything drawn as HTML. axe checks it again in a browser: see
    // docs/site.md > Accessibility.
    files: [
      'apps/{site,api,web}/src/**/*.tsx',
      'apps/api/e2e/*.tsx',
      'packages/ui/src/**/*.tsx',
    ],
    plugins: accessibility.configs.strict.plugins,
    rules: accessibility.configs.strict.rules,
  },
  layer(
    'model',
    ['storage', 'services', 'actions', 'hooks', 'components', 'app'],
    'model/ is plain data and functions; it imports nothing above it.',
  ),
  layer(
    'storage',
    ['services', 'actions', 'hooks', 'components', 'app'],
    'storage/ imports only model/.',
  ),
  layer(
    'services',
    ['actions', 'hooks', 'components', 'app'],
    'services/ import only model/ and storage/, and never React.',
  ),
  layer(
    'actions',
    ['hooks', 'components', 'app'],
    'actions/ never import views.',
  ),
  layer('hooks', ['components', 'app'], 'hooks/ never import views.'),
  layer(
    'components',
    ['storage', 'services', 'app'],
    'Views read through hooks/ and act through actions/.',
  ),
  layer(
    'app',
    ['storage', 'services'],
    'Screens read through hooks/ and act through actions/.',
  ),
  {
    files: ['apps/api/test/**/*.ts'],
    plugins: { vitest: vitestPlugin },
    rules: {
      ...vitestPlugin.configs.recommended.rules,
      'vitest/no-focused-tests': 'error',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    // node:test's test() returns a promise the runner awaits itself.
    files: [
      'apps/mobile/src/**/*.test.ts',
      'apps/web/{src,worker}/*.test.ts',
      'apps/site/{src,test}/*.test.ts',
      'packages/shared/src/*.test.ts',
    ],
    rules: { '@typescript-eslint/no-floating-promises': 'off' },
  },
];
