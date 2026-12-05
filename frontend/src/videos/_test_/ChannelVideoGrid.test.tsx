import { fireEvent, render, screen } from '@testing-library/react';
import { ChannelVideoGrid } from '../ChannelVideoGrid';
import { video } from '../../../test-support/videoFixtures';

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
