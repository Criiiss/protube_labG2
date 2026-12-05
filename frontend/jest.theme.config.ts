import config from './jest.config.ts';

const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };
export default {
  ...config,
  testMatch: ['<rootDir>/src/theme/**/*.test.{ts,tsx}'],
  collectCoverageFrom: ['src/theme/ThemeToggle.tsx'],
  coverageDirectory: 'coverage/theme',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: { global: threshold, './src/theme/ThemeToggle.tsx': threshold },
};
