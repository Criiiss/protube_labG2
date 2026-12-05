import { act, render, screen } from '@testing-library/react';
import { PublicProfilePage } from '../PublicProfilePage';
import { getPublicProfile } from '../profileApi';
import { useChannelVideos } from '../../videos/useChannelVideos';
import { deferred, profile } from '../../../test-support/profileFixtures';
import type { PublicProfile } from '../types';

jest.mock('../profileApi');
jest.mock('../../videos/useChannelVideos');

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(getPublicProfile).mockResolvedValue(profile);
  jest.mocked(useChannelVideos).mockReturnValue({ videos: [], loading: false, error: null });
});

it('uses a fallback for unexpected errors and for a missing profile', async () => {
  jest
    .mocked(getPublicProfile)
    .mockRejectedValueOnce('offline')
    .mockResolvedValueOnce(null as unknown as PublicProfile);
  const view = render(<PublicProfilePage username="first" />);
  expect(await screen.findByText('No se pudo cargar el perfil.')).toBeInTheDocument();
  view.rerender(<PublicProfilePage username="second" />);
  expect(await screen.findByText('Este usuario no existe.')).toBeInTheDocument();
});

it.each(['resolve', 'reject'] as const)('ignores outdated public profile requests that %s', async (completion) => {
  const old = deferred<PublicProfile>();
  const current = deferred<PublicProfile>();
  jest.mocked(getPublicProfile).mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  const view = render(<PublicProfilePage username="old" />);
  view.rerender(<PublicProfilePage username="new" />);
  await act(async () => {
    if (completion === 'resolve') old.resolve(profile);
    else old.reject(new Error('stale'));
    await old.promise.catch(() => undefined);
  });
  expect(screen.getByText('Cargando perfil...')).toBeInTheDocument();
  await act(async () => {
    current.resolve(profile);
    await current.promise;
  });
  expect(screen.getByRole('heading', { name: profile.displayName! })).toBeInTheDocument();
});

it('shows the video loading state after the public profile loads', async () => {
  jest.mocked(useChannelVideos).mockReturnValue({ videos: [], loading: true, error: null });
  render(<PublicProfilePage username="owner" />);
  expect(await screen.findByRole('status')).toHaveTextContent('Cargando vídeos...');
});
