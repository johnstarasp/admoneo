// Needs the firebase CLI (firebase-tools, installed globally). The Firestore emulator needs JDK 21+: scripts/test-rules.sh
// picks one (current java, $FIREBASE_JAVA_HOME, Homebrew openjdk, java_home -v 21+) for that run only; builds stay on JDK 17.
// Security-rules tests run in plain Node against the Firestore emulator (npm run test:rules).
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/rules-tests'],
  transform: { '^.+\\.tsx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
};
