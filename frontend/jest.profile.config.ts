import config from './jest.config.ts';

const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };

export default {
  ...config,
  testMatch: ['<rootDir>/src/profile/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/profile/*.{ts,tsx}'],
  coverageDirectory: 'coverage/profile',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: { global: threshold, './src/profile/*.{ts,tsx}': threshold },
};
