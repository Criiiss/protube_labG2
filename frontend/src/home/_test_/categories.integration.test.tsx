import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../../App';
import { api } from '../../auth/api';
import { video } from '../../../test-support/videoFixtures';

jest.mock('../../auth/api', () => ({ ...jest.requireActual('../../auth/api'), api: jest.fn() }));
jest.mock('../../auth/useSession', () => ({
  useSession: () => ({ user: null, loading: false, refresh: jest.fn(), setUser: jest.fn(), logout: jest.fn() }),
}));
jest.mock('../../home/useLibrary', () => ({
  useLibrary: () => ({
    library: { hidden: [], saved: [], later: [], liked: [], history: [], subscriptions: [] },
    toggle: jest.fn(),
    visit: jest.fn(),
  }),
}));
jest.mock('../../studio/useStudioNotifications', () => ({ useStudioNotifications: () => jest.fn() }));
jest.mock('../../components/home/Header', () => ({ Header: () => null }));
jest.mock('../../components/home/Sidebar', () => ({ Sidebar: () => null }));

it('filters the real home by database ids, including a video with several categories', async () => {
  window.history.replaceState(null, '', '/#/');
  jest.mocked(api).mockImplementation(async (path) =>
    path === '/catalog/categories'
      ? [
          { id: '7', label: 'Animals' },
          { id: '8', label: 'Science' },
        ]
      : [
          { ...video, id: 'a', title: 'Both categories', categoryIds: ['7', '8'] },
          { ...video, id: 'b', title: 'Science only', categoryIds: ['8'] },
          { ...video, id: 'c', title: 'Uncategorized', categoryIds: [] },
        ]
  );
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Animals' }));
  await waitFor(() => expect(screen.getByText('Both categories')).toBeInTheDocument());
  expect(screen.queryByText('Science only')).not.toBeInTheDocument();
  expect(screen.queryByText('Uncategorized')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Science' }));
  expect(screen.getByText('Both categories')).toBeInTheDocument();
  expect(screen.getByText('Science only')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
  expect(screen.getAllByText('Uncategorized').length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Música' })).not.toBeInTheDocument();
});
