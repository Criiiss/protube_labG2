import { fireEvent, render, screen } from '@testing-library/react';
import { ChannelVideoGrid } from '../ChannelVideoGrid';
import { video } from '../../../test-support/videoFixtures';

const studioId = '12345678-1234-1234-1234-123456789abc';
it.each([
  ['DRAFT', 'PRIVATE', 'Borrador'],
  ['SCHEDULED', 'PUBLIC', 'Programado'],
  ['PUBLISHED', 'PRIVATE', 'Privado'],
  ['PUBLISHED', 'UNLISTED', 'No listado'],
  ['PUBLISHED', 'PUBLIC', 'Público'],
])('lets owners preview and edit their %s / %s uploads', (status, visibility, label) => {
  render(
    <ChannelVideoGrid
      editable
      videos={[{ ...video, status, visibility, videoUrl: `/api/studio/play/${studioId}/720.mp4` }]}
    />
  );
  expect(screen.getByText(label)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: `Editar vídeo ${video.title}` })).toHaveAttribute(
    'href',
    `#/studio?edit=${studioId}`
  );
  fireEvent.click(screen.getByRole('button', { name: `Ver ${video.title}` }));
  expect(window.location.hash).toBe(`#/watch?id=${studioId}`);
});

it('does not expose editor controls on public channels or invent them for imported videos', () => {
  const view = render(<ChannelVideoGrid videos={[{ ...video, videoUrl: `/api/studio/play/${studioId}/720.mp4` }]} />);
  expect(screen.queryByRole('link', { name: /Editar vídeo/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: `Ver ${video.title}` }));
  expect(window.location.hash).toBe(`#/watch?video=${encodeURIComponent(video.id)}`);
  view.rerender(<ChannelVideoGrid editable videos={[{ ...video, videoUrl: undefined }]} />);
  expect(screen.queryByRole('link', { name: /Editar vídeo/ })).not.toBeInTheDocument();
});

it('renders the default empty state', () => {
  render(<ChannelVideoGrid videos={[]} />);
  expect(screen.getByRole('heading')).toHaveTextContent('Todavía no hay vídeos publicados');
  expect(screen.getByText('Los vídeos públicos de este canal aparecerán aquí.')).toBeInTheDocument();
});

it('allows a custom empty state for another tab', () => {
  render(<ChannelVideoGrid videos={[]} emptyTitle="Sin borradores" emptyDescription="Crea un vídeo" />);
  expect(screen.getByRole('heading')).toHaveTextContent('Sin borradores');
  expect(screen.getByText('Crea un vídeo')).toBeInTheDocument();
});

it('renders each video and opens the selected encoded video id', () => {
  window.location.hash = '';
  render(<ChannelVideoGrid videos={[video, { ...video, id: 'second', title: 'Second video' }]} />);
  expect(screen.getAllByRole('article')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Ver Test video' }));
  expect(window.location.hash).toBe('#/watch?video=clip%2Fa%20%26%20b');
  fireEvent.click(screen.getByRole('button', { name: 'Second video' }));
  expect(window.location.hash).toBe('#/watch?video=second');
});
