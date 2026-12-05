import { fireEvent, render, screen } from '@testing-library/react';
import { VideoCard } from '../home/VideoCard';
import { video } from '../../../test-support/videoFixtures';

it('supports normal selection without subscription controls', () => {
  const select = jest.fn();
  render(<VideoCard video={video} onSelect={select} />);
  fireEvent.click(screen.getByRole('button', { name: `Ver ${video.title}` }));
  fireEvent.click(screen.getByRole('button', { name: video.title }));
  expect(select).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('button', { name: /Opciones/ })).not.toBeInTheDocument();
});

it('offers subscribe and unsubscribe consistently with the persisted state', () => {
  const action = jest.fn();
  const view = render(<VideoCard video={video} onSelect={jest.fn()} onAction={action} />);
  fireEvent.click(screen.getByRole('button', { name: /Opciones/ }));
  fireEvent.click(screen.getByRole('button', { name: `Suscribirse a ${video.channel}` }));
  expect(action).toHaveBeenCalledWith('subscriptions', video);
  view.rerender(
    <VideoCard video={video} onSelect={jest.fn()} onAction={action} selectedActions={['subscriptions', 'saved']} />
  );
  fireEvent.click(screen.getByRole('button', { name: /Opciones/ }));
  fireEvent.click(screen.getByRole('button', { name: `✓ Cancelar suscripción a ${video.channel}` }));
  expect(action).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: /Opciones/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar opciones' }));
  expect(screen.queryByRole('button', { name: /Cancelar suscripción/ })).not.toBeInTheDocument();
});

it('builds Studio thumbnail URLs without affecting the original video selection', () => {
  const { container } = render(
    <VideoCard video={{ ...video, thumbnail: '/api/studio/play/id/thumbnail' }} onSelect={jest.fn()} />
  );
  expect(container.querySelector('img')).toHaveAttribute('src', 'other/api/studio/play/id/thumbnail');
});
