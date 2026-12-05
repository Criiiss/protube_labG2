import config from './jest.config.ts';

export default {
  ...config,
  testMatch: ['<rootDir>/src/studio/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/studio/**/*.{ts,tsx}', '!src/studio/**/*.test.{ts,tsx}'],
  coverageDirectory: 'coverage/studio',
  coverageReporters: ['text', 'json', 'json-summary', 'html'],
  coverageThreshold: {
    global: { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/studio/*.{ts,tsx}': { branches: 90, functions: 90, lines: 90, statements: 90 },
  },
};
