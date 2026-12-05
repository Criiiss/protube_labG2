import config from './jest.config.ts';
const threshold = { branches: 90, functions: 90, lines: 90, statements: 90 };
export default {
  ...config,
  testMatch: ['<rootDir>/src/playlists/__tests__/*.test.tsx'],
  collectCoverageFrom: ['src/playlists/*.tsx', 'src/playlists/playlistsApi.ts'],
  coverageDirectory: 'coverage/playlists',
  coverageReporters: ['text', 'json-summary', 'html'],
  coverageThreshold: {
    global: threshold,
    './src/playlists/PlaylistDialog.tsx': threshold,
    './src/playlists/PlaylistPages.tsx': threshold,
    './src/playlists/playlistsApi.ts': threshold,
  },
};
