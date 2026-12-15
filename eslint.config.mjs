import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const targetFiles = [
  'apps/web/src/**/*.{ts,tsx,js,jsx}',
  'packages/*/src/**/*.{ts,tsx,js,jsx}',
];

export default [
  {
    ignores: [
      '**/dist/**',
      '**/storybook-static/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/*.d.ts',
    ],
  },
  {
    ...js.configs.recommended,
    files: targetFiles,
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: targetFiles,
  })),
  {
    files: targetFiles,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2022,
      },
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
          destructuredArrayIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/ban-ts-comment': 'warn',
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-control-regex': 'off',
      'no-useless-escape': 'warn',
      'prefer-const': 'warn',
    },
  },
];
