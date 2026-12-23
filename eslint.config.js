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
          ],
        },
      ],
    },
  },
]);
