import config from './jest.config.ts';

const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };

export default {
  ...config,
  testMatch: ['<rootDir>/src/videos/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/videos/*.{ts,tsx}'],
  coverageDirectory: 'coverage/videos',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: { global: threshold, './src/videos/*.{ts,tsx}': threshold },
};
