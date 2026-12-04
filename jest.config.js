// Set before Jest spawns workers so they inherit it.
process.env.TZ = 'Europe/Athens';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // jest-expo's environment, plus a hook for tests that move the device to another time zone.
  testEnvironment: '<rootDir>/test/support/time-zone-environment.js',
  setupFiles: ['@shopify/flash-list/jestSetup', 'react-native-gesture-handler/jestSetup'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // jest-expo's defaults plus @shopify/flash-list, which ships ESM.
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|native-base|standard-navigation|@shopify/flash-list))',
    '/node_modules/react-native-reanimated/plugin/',
  ],
  // Agent worktrees under .claude/ hold full copies of the repo; never collect or resolve them.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/.claude/', '/rules-tests/'],
  modulePathIgnorePatterns: ['<rootDir>/.claude/'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@test/(.*)$': '<rootDir>/test/$1',
    '^@modules/(.*)$': '<rootDir>/modules/$1',
  },
};
