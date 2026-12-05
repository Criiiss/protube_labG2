import config from './jest.config.ts';
const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };
export default {
  ...config,
  testMatch: ['<rootDir>/src/home/_test_/categories*.test.tsx'],
  collectCoverageFrom: [
    'src/home/useCategories.ts',
    'src/home/categoryFilter.ts',
    'src/components/home/CategoryBar.tsx',
  ],
  coverageDirectory: 'coverage/categories',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: {
    global: threshold,
    './src/home/useCategories.ts': threshold,
    './src/home/categoryFilter.ts': threshold,
    './src/components/home/CategoryBar.tsx': threshold,
  },
};
