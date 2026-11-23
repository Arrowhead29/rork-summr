module.exports = {
  preset: 'jest-expo/ios',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/$1' },
  setupFiles: ['<rootDir>/__tests__/setup.js'],
  // The screen tests are heavy and timed: run side by side they starve each
  // other and time out, so `bun run test` runs them one file at a time.
  testTimeout: 30000,
  testMatch: ['<rootDir>/__tests__/**/*.test.tsx'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|lucide-react-native|@nkzw/.*|expo-text-extractor)',
  ],
};
