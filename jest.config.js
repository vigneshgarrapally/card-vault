const fs = require('node:fs');

const strict = { branches: 95, functions: 95, lines: 95, statements: 95 };

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: { '^react-native-quick-crypto$': 'react-native-quick-crypto/jest' },
  // Other sessions' worktrees live in .claude/worktrees with their own copy of the tests.
  modulePathIgnorePatterns: ['<rootDir>/.claude/'],
  setupFilesAfterEnv: ['<rootDir>/test-utils/jest-setup.ts'],
  testTimeout: 15000,
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
    // Jest fails on a threshold path with no files, so each 95% gate switches on once its folder exists.
    ...Object.fromEntries(
      ['./src/crypto/', './src/backup/'].filter((d) => fs.existsSync(d)).map((d) => [d, strict]),
    ),
  },
};
