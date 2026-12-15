import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Board values are player ids and player 1 is 0, so `if (board[key])` treats
// player 1's squares as empty. Require an explicit `!== undefined` instead.
const BOARD_ACCESS = 'MemberExpression[computed=true]:matches([object.name=/[bB]oard$/], [object.property.name=/[bB]oard$/])';
const truthyBoardMessage =
  "Don't test a board square for truthiness: player 1's cubes are stored as 0. Compare with !== undefined.";
const noTruthyBoardChecks = [
  'error',
  ...[
    `:matches(IfStatement, ConditionalExpression, WhileStatement, DoWhileStatement, ForStatement) > ${BOARD_ACCESS}.test`,
    `LogicalExpression > ${BOARD_ACCESS}`,
    `UnaryExpression[operator='!'] > ${BOARD_ACCESS}`
  ].map(selector => ({ selector, message: truthyBoardMessage }))
];

export default [
  {
    ignores: ['**/node_modules/**', '**/dist/**', 'logs/**']
  },
  js.configs.recommended,
  {
    rules: {
      'no-restricted-syntax': noTruthyBoardChecks,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^(_|React$)', caughtErrors: 'none' }],
      eqeqeq: ['error', 'smart']
    }
  },
  {
    files: ['server/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node
    }
  },
  {
    // Shared rules run in both Node and the browser, so only universal globals
    files: ['shared/**/*.{js,ts}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals['shared-node-browser']
    }
  },
  // TypeScript (shared rules and protocol, server protocol). Type checking itself
  // is done by `npm run typecheck`; this adds the TypeScript-aware lint rules.
  ...tseslint.configs.recommended.map(config => ({ ...config, files: ['**/*.ts'] })),
  {
    files: ['**/*.ts'],
    rules: {
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }]
    }
  },
  {
    files: ['server/**/*.ts'],
    languageOptions: { globals: globals.node }
  },
  {
    files: ['client/*.config.js'],
    languageOptions: {
      sourceType: 'module',
      globals: globals.node
    }
  },
  {
    files: ['client/src/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } }
    },
    settings: { react: { version: '18.3' } },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      'react/prop-types': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn'
    }
  },
  {
    // react-three-fiber elements take three.js props (args, castShadow, ...)
    files: ['client/src/components/board3d/**/*.{js,jsx}'],
    rules: { 'react/no-unknown-property': 'off' }
  }
];
