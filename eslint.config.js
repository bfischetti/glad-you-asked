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
    // Dates and times become text in one place: src/i18n/format.ts.
    files: ['**/*.{js,jsx,ts,tsx}'],
    ignores: ['src/i18n/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[property.name=/^toLocale(Date|Time)?String$/]',
          message: 'Format dates and times with the helpers in src/i18n/format.ts.',
        },
        {
          selector: "MemberExpression[object.name='Intl'][property.name='DateTimeFormat']",
          message: 'Format dates and times with the helpers in src/i18n/format.ts.',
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
