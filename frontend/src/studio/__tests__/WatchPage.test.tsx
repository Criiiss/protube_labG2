import { act, fireEvent, render, screen } from '@testing-library/react';
import { WatchPage } from '../WatchPage';
import { studioPlayback } from '../api';
import { deferred } from '../../../test-support/studioFixtures';

jest.mock('../api', () => ({ studioPlayback: jest.fn(), studioUrl: (path: string) => 'other/studio' + path }));
beforeEach(() => jest.resetAllMocks());
const video = {
  id: 'u',
  title: 'Film',
  channel: 'Author',
  description: 'Details',
  tags: ['one', 'two'],
  category: 'music',
  language: 'es',
  ageRestricted: true,
  commentsAllowed: false,
};
it('renders video metadata, privacy notices and switches between the three qualities', async () => {
  jest.mocked(studioPlayback).mockResolvedValue(video);
  render(<WatchPage id="u" />);
  expect(screen.getByRole('status')).toHaveTextContent('Cargando');
  expect(await screen.findByRole('heading', { name: 'Film' })).toBeInTheDocument();
  expect(screen.getByLabelText('Film')).toHaveAttribute('src', 'other/studio/play/u/720.mp4');
  expect(screen.getByText('Mayores de 18 años')).toBeInTheDocument();
  expect(screen.getByText(/comentarios están desactivados/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Calidad'), { target: { value: '1080' } });
  expect(screen.getByLabelText('Film')).toHaveAttribute('src', 'other/studio/play/u/1080.mp4');
});
it('does not show age or comments restrictions when they are disabled', async () => {
  jest.mocked(studioPlayback).mockResolvedValue({ ...video, tags: [], ageRestricted: false, commentsAllowed: true });
  render(<WatchPage id="u" />);
  await screen.findByText('Film');
  expect(screen.queryByText('Mayores de 18 años')).not.toBeInTheDocument();
  expect(screen.queryByText(/comentarios están desactivados/)).not.toBeInTheDocument();
});
it('reports inaccessible videos', async () => {
  jest.mocked(studioPlayback).mockRejectedValue(new Error('Not available'));
  render(<WatchPage id="u" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Not available');
});
it.each([true, false])('ignores a late response after leaving the player: %s', async (success) => {
  const pending = deferred<typeof video>();
  jest.mocked(studioPlayback).mockReturnValue(pending.promise);
  const view = render(<WatchPage id="u" />);
  view.unmount();
  await act(async () => {
    if (success) pending.resolve(video);
    else pending.reject(new Error('late'));
  });
});
