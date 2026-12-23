// Pinned so local-time tests, DST changes included, give the same result on every machine.
// It has to be set here: Node ignores changes to TZ made from inside a Jest test.
process.env.TZ = 'America/New_York';

const preset = require('jest-expo/jest-preset');

/** Packages published only as ES modules, which Jest has to transpile. */
const esmPackages = ['@noble', '@scure'];

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) =>
    pattern.replace('(?!(', `(?!(${esmPackages.join('|')}|`),
  ),
};
