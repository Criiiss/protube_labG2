import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProfilePage } from '../ProfilePage';
import * as api from '../profileApi';
import { useChannelVideos } from '../../videos/useChannelVideos';
import { deferred, profile } from '../../../test-support/profileFixtures';
import type { MyProfile } from '../types';
import { video } from '../../../test-support/videoFixtures';

jest.mock('../profileApi');
jest.mock('../../videos/useChannelVideos');
jest.mock('../../analytics/AnalyticsPage', () => ({ AnalyticsPage: () => <p>Panel de analíticas</p> }));
const requests = jest.mocked(api);
const channel = jest.mocked(useChannelVideos);

beforeEach(() => {
  jest.resetAllMocks();
  requests.getMyProfile.mockResolvedValue(profile);
  requests.updateProfile.mockResolvedValue(profile);
  requests.changeUsername.mockResolvedValue({ ...profile, username: 'new_owner' });
  channel.mockReturnValue({ videos: [], loading: false, error: null });
});

it('provides an editor link for the uploaded videos in scheduled and draft tabs', async () => {
  const studioId = '12345678-1234-1234-1234-123456789abc';
  channel.mockImplementation((_id, tab) => ({
    videos: [
      { ...video, status: tab === 'drafts' ? 'DRAFT' : 'SCHEDULED', videoUrl: `/api/studio/play/${studioId}/720.mp4` },
    ],
    loading: false,
    error: null,
  }));
  render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  await screen.findByRole('button', { name: 'Editar perfil' });
  for (const tab of ['Programados', 'Borradores']) {
    fireEvent.click(screen.getByRole('tab', { name: tab }));
    expect(screen.getByRole('link', { name: `Editar vídeo ${video.title}` })).toHaveAttribute(
      'href',
      `#/studio?edit=${studioId}`
    );
  }
});

it('loads the owner profile and switches between all video tabs and analytics', async () => {
  render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  expect(screen.getByText('Cargando perfil...')).toBeInTheDocument();
  await screen.findByRole('button', { name: 'Editar perfil' });
  expect(requests.getMyProfile).toHaveBeenCalledWith(1);
  for (const [tab, status, title, description] of [
    [
      'Programados',
      'scheduled',
      'Todavía no hay vídeos programados',
      'Los vídeos programados solo serán visibles para ti.',
    ],
    [
      'Archivados',
      'archived',
      'Todavía no hay vídeos archivados',
      'Los vídeos archivados solo serán visibles para ti.',
    ],
    ['Borradores', 'drafts', 'Todavía no hay borradores', 'Tus borradores solo serán visibles para ti.'],
    [
      'Publicados',
      'published',
      'Todavía no hay vídeos publicados',
      'Los vídeos públicos de este canal aparecerán aquí.',
    ],
  ] as const) {
    fireEvent.click(screen.getByRole('tab', { name: tab }));
    expect(screen.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
    expect(channel).toHaveBeenLastCalledWith(1, status, true);
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
  }
  fireEvent.click(screen.getByRole('button', { name: 'Analíticas' }));
  expect(screen.getByText('Panel de analíticas')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Vídeos publicados' }));
  expect(screen.getByRole('tab', { name: 'Publicados' })).toBeInTheDocument();
});

it('renders video loading and errors before the grid', async () => {
  channel.mockReturnValue({ videos: [], loading: true, error: null });
  const view = render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  expect(await screen.findByRole('status')).toHaveTextContent('Cargando vídeos...');
  expect(screen.queryByText('Todavía no hay vídeos publicados')).not.toBeInTheDocument();
  channel.mockReturnValue({ videos: [], loading: false, error: 'Video failure' });
  view.rerender(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('Video failure');
});

it.each([new Error('Server error'), 'offline'])('shows load failures: %s', async (failure) => {
  requests.getMyProfile.mockRejectedValue(failure);
  render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  expect(await screen.findByRole('heading', { name: 'No se pudo cargar el perfil' })).toBeInTheDocument();
  expect(
    screen.getByText(failure instanceof Error ? failure.message : 'No se pudo cargar el perfil.')
  ).toBeInTheDocument();
});

it('shows a missing profile when the API returns no profile', async () => {
  requests.getMyProfile.mockResolvedValue(null as unknown as MyProfile);
  render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Perfil no encontrado' })).toBeInTheDocument();
});

it('integrates editing, username changes and the parent update notification', async () => {
  const updated = jest.fn();
  render(<ProfilePage userId={1} onUpdated={updated} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }));
  fireEvent.change(screen.getByRole('textbox', { name: /Nombre de usuario/ }), { target: { value: 'new_owner' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await screen.findByRole('button', { name: 'Editar perfil' });
  expect(requests.updateProfile).toHaveBeenCalledWith(1, {
    displayName: profile.displayName,
    biography: profile.biography,
    avatarUrl: null,
    bannerUrl: null,
  });
  expect(requests.changeUsername).toHaveBeenCalledWith(1, { username: 'new_owner' });
  expect(updated).toHaveBeenCalledTimes(2);
  expect(screen.getByText('@new_owner')).toBeInTheDocument();
});

it('keeps the editor available after metadata or username failures', async () => {
  requests.updateProfile.mockRejectedValueOnce(new Error('Save failed')).mockResolvedValue(profile);
  requests.changeUsername.mockRejectedValueOnce(new Error('Username taken'));
  render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }));
  fireEvent.change(screen.getByRole('textbox', { name: /Nombre de usuario/ }), { target: { value: 'new_owner' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
  expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Username taken');
  fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar' })[0]);
  expect(screen.getByRole('button', { name: 'Editar perfil' })).toBeInTheDocument();
});

it('removes avatar and banner through their API operations', async () => {
  const withImages = { ...profile, avatarUrl: 'avatar', bannerUrl: 'banner' };
  requests.getMyProfile.mockResolvedValue(withImages);
  requests.removeAvatar.mockResolvedValue({ ...withImages, avatarUrl: null });
  requests.removeBanner.mockResolvedValue({ ...profile });
  render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[0]);
  await waitFor(() => expect(screen.queryByAltText('Previsualización de foto de perfil')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
  await waitFor(() => expect(screen.queryByAltText('Previsualización de banner del canal')).not.toBeInTheDocument());
  expect(requests.removeAvatar).toHaveBeenCalledWith(1);
  expect(requests.removeBanner).toHaveBeenCalledWith(1);
});

it.each(['resolve', 'reject'] as const)('ignores a previous user request that later %ss', async (completion) => {
  const old = deferred<MyProfile>();
  const current = deferred<MyProfile>();
  requests.getMyProfile.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  const view = render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  view.rerender(<ProfilePage userId={2} onUpdated={jest.fn()} />);
  await act(async () => {
    if (completion === 'resolve') old.resolve(profile);
    else old.reject(new Error('stale'));
    await old.promise.catch(() => undefined);
  });
  expect(screen.getByText('Cargando perfil...')).toBeInTheDocument();
  await act(async () => {
    current.resolve({ ...profile, userId: 2 });
    await current.promise;
  });
  expect(screen.getByRole('button', { name: 'Editar perfil' })).toBeInTheDocument();
});

it('shows a refresh failure alongside an already loaded profile', async () => {
  const view = render(<ProfilePage userId={1} onUpdated={jest.fn()} />);
  await screen.findByRole('button', { name: 'Editar perfil' });
  requests.getMyProfile.mockRejectedValueOnce(new Error('Refresh failed'));
  view.rerender(<ProfilePage userId={2} onUpdated={jest.fn()} />);
  expect(await screen.findByRole('status')).toHaveTextContent('Refresh failed');
  expect(screen.getByRole('button', { name: 'Editar perfil' })).toBeInTheDocument();
});
