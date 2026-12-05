import config from './jest.config.ts';

export default {
  ...config,
  testMatch: ['<rootDir>/src/auth/**/*test.{ts,tsx}'],
  collectCoverageFrom: ['src/auth/**/*.{ts,tsx}', '!src/auth/**/*.test.{ts,tsx}'],
  coverageDirectory: 'coverage/auth',
  coverageReporters: ['text', 'json', 'json-summary', 'html'],
  coverageThreshold: {
    global: { branches: 90, functions: 90, lines: 90, statements: 90 },
    './src/auth/*.{ts,tsx}': { branches: 90, functions: 90, lines: 90, statements: 90 },
  },
};
