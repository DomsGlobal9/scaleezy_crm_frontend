// ESLint for CRM's app (the engineering audit, 7 Dec). Mistakes are errors and fail `npm run lint`.
// The size limits the audit measured against are warnings for now: today's count is the ceiling
// (`--max-warnings` in package.json), so a change may lower it but never add one. Lower the ceiling as screens are split.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'scripts/screenshots/**', 'scripts/brand/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } }
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.flat['recommended-latest'].rules,
      // Mistakes.
      'react-hooks/rules-of-hooks': 'error',
      // Only about the React Compiler, which this app does not use.
      'react-hooks/preserve-manual-memoization': 'off',
      // Copying loaded data into a form is how the screens work today; each costs one extra render, not a wrong one.
      'react-hooks/set-state-in-effect': 'warn',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'eqeqeq': ['error', 'smart'],
      'prefer-const': ['error', { destructuring: 'all' }],

      // The audit's limits (the rubric's thresholds), as warnings until the screens are split.
      // (JSX's `a && <b/>` counts as a branch, so a screen's number runs higher than the same logic on the server.)
      'complexity': ['warn', 20],
      'max-depth': ['warn', 4],
      'max-lines-per-function': ['warn', { max: 80, skipBlankLines: true, skipComments: true }],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }]
    }
  },
  {
    // The screen tests (Playwright, run with node): long by nature, one test is one story.
    files: ['scripts/**/*.mjs', 'eslint.config.js', 'vite.config.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }],
      'prefer-const': ['error', { destructuring: 'all' }],
      // Best-effort clean-up after a failed run, and a theme set where storage may be blocked.
      'no-empty': ['error', { allowEmptyCatch: true }]
    }
  }
];
