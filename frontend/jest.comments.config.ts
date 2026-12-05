import config from './jest.config.ts';

const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };

export default {
  ...config,
  testMatch: ['<rootDir>/src/comments/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/comments/*.{ts,tsx}'],
  coverageDirectory: 'coverage/comments',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: { global: threshold, './src/comments/*.{ts,tsx}': threshold },
};
