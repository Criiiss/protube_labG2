import config from './jest.config.ts';
const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };
export default {
  ...config,
  testMatch: [
    '<rootDir>/src/subscriptions/**/*.test.{ts,tsx}',
    '<rootDir>/src/components/__tests__/VideoCard.subscription.test.tsx',
  ],
  collectCoverageFrom: [
    'src/subscriptions/*.{ts,tsx}',
    '!src/subscriptions/*.test.{ts,tsx}',
    'src/components/home/VideoCard.tsx',
  ],
  coverageDirectory: 'coverage/subscriptions',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: {
    global: threshold,
    './src/subscriptions/*.{ts,tsx}': threshold,
    './src/components/home/VideoCard.tsx': threshold,
  },
};
