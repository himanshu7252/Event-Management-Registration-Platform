import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['dist/'] },
  {
    ...js.configs.recommended,
    files: ['*.js', 'tests/**/*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    ...js.configs.recommended,
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...js.configs.recommended.rules, ...reactHooks.configs.recommended.rules },
  },
];
