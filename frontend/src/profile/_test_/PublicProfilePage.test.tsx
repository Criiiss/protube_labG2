import { render, screen } from '@testing-library/react';
import { PublicProfilePage } from '../PublicProfilePage';
import { getPublicProfile } from '../profileApi';
import { getPublicChannelVideos } from '../../videos/channelVideosApi';
import type { Video } from '../../data/home';

jest.mock('../profileApi', () => ({ getPublicProfile: jest.fn() }));
jest.mock('../../videos/channelVideosApi', () => ({
  getPublicChannelVideos: jest.fn(),
  getMyChannelVideos: jest.fn(),
}));

const profile = {
  userId: 12,
  username: 'twenty one pilots',
  displayName: 'twenty one pilots',
  biography: null,
  avatarUrl: null,
  bannerUrl: null,
  createdAt: '2026-10-14T16:39:00Z',
};
const video: Video = {
  id: '3',
  title: 'Twenty One Pilots - City Walls (Official Video)',
  channel: 'twenty one pilots',
  views: '21488741 visualizaciones',
  published: '',
  duration: '0:27',
  categoryId: 'music',
  thumbnail: '/media/3.webp',
  createdAt: '2025-09-12T10:00:00Z',
};

describe('PublicProfilePage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows another channel with the same layout as your profile, but read-only', async () => {
    jest.mocked(getPublicProfile).mockResolvedValue(profile);
    jest.mocked(getPublicChannelVideos).mockResolvedValue([video]);
    render(<PublicProfilePage username="twenty one pilots" />);
    expect(await screen.findByText('City Walls', { exact: false })).toBeInTheDocument();
    expect(getPublicProfile).toHaveBeenCalledWith('twenty one pilots');
    expect(getPublicChannelVideos).toHaveBeenCalledWith(12);
    expect(screen.getByLabelText('Estadísticas del canal')).toHaveTextContent('1vídeos');
    expect(screen.getByRole('tab', { name: 'Publicados' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar perfil/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Analíticas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Borradores' })).not.toBeInTheDocument();
  });

  it('shows the empty state when the channel has no public videos', async () => {
    jest.mocked(getPublicProfile).mockResolvedValue(profile);
    jest.mocked(getPublicChannelVideos).mockResolvedValue([]);
    render(<PublicProfilePage username="twenty one pilots" />);
    expect(await screen.findByText('Todavía no hay vídeos publicados')).toBeInTheDocument();
  });

  it('shows the error when the videos cannot be loaded', async () => {
    jest.mocked(getPublicProfile).mockResolvedValue(profile);
    jest.mocked(getPublicChannelVideos).mockRejectedValue(new Error('No se pudieron cargar los vídeos.'));
    render(<PublicProfilePage username="twenty one pilots" />);
    expect(await screen.findByText('No se pudieron cargar los vídeos.')).toBeInTheDocument();
  });

  it('says when the channel does not exist', async () => {
    jest.mocked(getPublicProfile).mockRejectedValue(new Error('Profile for user nadie not found'));
    render(<PublicProfilePage username="nadie" />);
    expect(await screen.findByRole('heading', { name: 'Perfil no encontrado' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '#/');
  });
});
