// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    ignores: ['node_modules/*', '.expo/*', 'dist/*', 'ios/*', 'android/*', 'coverage/*'],
  },
  {
    // withExclusiveTransactionAsync opens a second connection without foreign keys
    // (see configureConnection in src/db/index.ts).
    files: ['**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'withExclusiveTransactionAsync',
          message:
            'Use writeTx from src/db/tx.ts: exclusive transactions open a connection without foreign keys.',
        },
        {
          property: 'withTransactionAsync',
          message:
            'Use writeTx from src/db/tx.ts: overlapping transactions on the one connection undo each other.',
        },
      ],
    },
  },
  {
    // Migrations run before anything else, so they may open their transactions directly.
    files: ['src/db/migrate.ts', 'src/db/testing/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          property: 'withExclusiveTransactionAsync',
          message: 'Exclusive transactions open a connection without foreign keys.',
        },
      ],
    },
  },
  {
    // node:sqlite is for tests only; the app uses expo-sqlite.
    files: ['app/**/*.{ts,tsx}', 'src/**/*.{ts,tsx}'],
    ignores: ['**/__tests__/**', 'src/db/testing/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'node:sqlite', message: 'Tests only: the app uses expo-sqlite.' }] },
      ],
    },
  },
  {
    // Domain rules stay pure: no React, React Native or Expo, directly or through src/db.
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react/*',
            'react-native',
            'react-native-*',
            'expo',
            'expo-*',
            '@expo/*',
            '@/db',
            '@/db/*',
            '**/db',
            '**/db/*',
            'node:sqlite',
          ],
        },
      ],
    },
  },
]);
