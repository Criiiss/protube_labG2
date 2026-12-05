import { fireEvent, render, screen } from '@testing-library/react';
import { VideoPlayer } from '../VideoPlayer';
import { video } from '../../../test-support/videoFixtures';
import { CommentsSection } from '../../comments/CommentsSection';

jest.mock('../../utils/Env', () => ({
  getEnv: () => ({ MEDIA_BASE_URL: 'https://media.test', API_BASE_URL: 'https://api.test/api' }),
}));
jest.mock('../../comments/CommentsSection', () => ({ CommentsSection: jest.fn(() => <div data-testid="comments" />) }));

it('renders video metadata, playback controls, channel link and comments with the current user', () => {
  const user = { id: 2, username: 'owner', displayName: 'Owner', avatarUrl: null };
  const { container } = render(<VideoPlayer video={{ ...video, createdAt: '2026-01-02T12:00:00Z' }} user={user} />);
  const player = container.querySelector('video')!;
  expect(player).toHaveAttribute('src', 'https://media.test/clip.mp4');
  expect(player).toHaveAttribute('poster', 'https://media.test/cover.png');
  expect(player).toHaveAttribute('controls');
  expect(player).toHaveAttribute('preload', 'metadata');
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Test video');
  expect(screen.getByText('Video description')).toBeInTheDocument();
  expect(screen.getByText('02/01/2026')).toBeInTheDocument();
  expect(screen.getByText('10 visualizaciones')).toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAttribute('href', '#/profile-public?username=first_last');
  expect(jest.mocked(CommentsSection).mock.calls.at(-1)?.[0]).toEqual({ videoId: video.id, user });
});

it.each([
  ['http://video.test/v.mp4', 'http://video.test/v.mp4'],
  ['https://video.test/v.mp4', 'https://video.test/v.mp4'],
  ['data:video/mp4;base64,abc', 'data:video/mp4;base64,abc'],
  ['/api/studio/play/1/source', 'https://api.test/api/studio/play/1/source'],
  ['/clips/local.mp4', '/clips/local.mp4'],
])('resolves video paths %s', (path, expected) => {
  const { container } = render(<VideoPlayer video={{ ...video, videoUrl: path }} user={null} />);
  expect(container.querySelector('video')).toHaveAttribute('src', expected);
});

it('shows a loading failure after a media error', () => {
  const { container } = render(<VideoPlayer video={video} user={null} />);
  fireEvent.error(container.querySelector('video')!);
  expect(screen.getByRole('alert')).toHaveTextContent('No se ha podido cargar este vídeo.');
  expect(container.querySelector('video')).not.toBeInTheDocument();
});

it('shows unavailable media, missing description and no empty publication date', () => {
  const { container } = render(
    <VideoPlayer
      video={{ ...video, videoUrl: undefined, thumbnail: '', published: '', description: null }}
      user={null}
    />
  );
  expect(screen.getByRole('alert')).toHaveTextContent('Este vídeo todavía no tiene un archivo disponible.');
  expect(screen.getByText('Este vídeo no tiene descripción.')).toBeInTheDocument();
  expect(container.querySelectorAll('.video-player-meta span')).toHaveLength(1);
});

it.each([
  [undefined, 'first_last', 'FL'],
  [null, 'first', 'F'],
  ['  ', 'first_last', 'FL'],
  ['Mary Ann Smith', 'user', 'MA'],
  [null, '', '?'],
] as const)('uses initials without an avatar: %s / %s', (displayName, channel, initials) => {
  const { container } = render(
    <VideoPlayer video={{ ...video, displayName, channel, description: ' ' }} user={null} />
  );
  expect(container.querySelector('.video-player-avatar-fallback')).toHaveTextContent(initials);
  expect(screen.getByText('Este vídeo no tiene descripción.')).toBeInTheDocument();
});

it('shows the display name and hides a broken avatar', () => {
  render(
    <VideoPlayer
      video={{ ...video, channel: 'a/b & c', displayName: ' Friendly Name ', avatarUrl: '/media/avatar.png' }}
      user={null}
    />
  );
  const image = screen.getByRole('img', { name: 'Foto de perfil de Friendly Name' });
  expect(image).toHaveAttribute('src', 'https://media.test/avatar.png');
  expect(screen.getByRole('link')).toHaveAttribute('href', '#/profile-public?username=a%2Fb%20%26%20c');
  fireEvent.error(image);
  expect(image).toHaveStyle({ display: 'none' });
});
