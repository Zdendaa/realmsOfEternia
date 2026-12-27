import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/*.tsbuildinfo'] },

  js.configs.recommended,
  ...tseslint.configs.strict,

  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // Browser client (React + R3F)
  {
    files: ['apps/client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
  },

  // Node: server and tooling config files
  {
    files: [
      'apps/server/**/*.ts',
      '**/*.config.{js,ts}',
      'packages/*/scripts/**/*.mjs',
      'apps/client/scripts/**/*.mjs',
    ],
    languageOptions: { globals: globals.node },
  },

  // Lockstep multiplayer: the simulation and everything it is built from must compute the
  // same in every browser. These are "implementation approximated" in JavaScript.
  {
    files: ['packages/{shared,sim,game-data}/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        ...[
          ...['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'hypot', 'pow', 'cbrt'],
          ...['exp', 'expm1', 'log', 'log2', 'log10', 'log1p'],
          ...['sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'fround'],
        ].map((property) => ({
          object: 'Math',
          property,
          message: 'Browsers may round it differently: use `dmath` from @roe/shared.',
        })),
        { object: 'Math', property: 'random', message: 'Use the seeded RNG.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "BinaryExpression[operator='**']:not([right.value=2])",
          message: 'Only `** 2` is exact in every engine: multiply, or use Math.sqrt.',
        },
        {
          selector: "AssignmentExpression[operator='**=']",
          message: 'Only `** 2` is exact in every engine: multiply instead.',
        },
      ],
    },
  },

  // Must stay last: disables stylistic rules that conflict with Prettier.
  prettier,
);
