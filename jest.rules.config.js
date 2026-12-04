// Needs the firebase CLI (firebase-tools, installed globally) and JDK 21+ on PATH for the Firestore emulator.
// Security-rules tests run in plain Node against the Firestore emulator (npm run test:rules).
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/rules-tests'],
  transform: { '^.+\\.tsx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
};
