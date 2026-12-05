import { act, fireEvent, render, screen } from '@testing-library/react';
import { VideoCard } from '../../components/home/VideoCard';
import { VideoPlayer } from '../../videos/VideoPlayer';
import { noteSource, setConsent } from '../track';

// checks that the real components send the analytics, not only track.ts on its own
const analytics = () =>
  fetchMock.mock.calls
    .filter(([url]) => String(url).includes('/analytics/'))
    .map(([url, init]) => ({ path: String(url).split('/analytics/')[1], body: JSON.parse(String(init?.body)) }));
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

const video = {
  id: '42',
  title: 'Mi vídeo',
  channel: 'canal',
  views: '10 visualizaciones',
  published: 'hace 1 día',
  duration: '1:00',
  categoryId: 'all',
  thumbnail: '/thumb.png',
  videoUrl: '/media/42.mp4',
};

describe('analytics in the app', () => {
  beforeEach(() => {
    fetchMock.resetMocks();
    localStorage.clear();
    fetchMock.mockResponse((request) =>
      Promise.resolve(request.url.endsWith('/analytics/play') ? JSON.stringify({ playId: 7 }) : '[]')
    );
  });

  it('the player sends the play and the seconds really watched', async () => {
    setConsent('granted');
    noteSource('/search', 'gatos');
    const { unmount } = render(<VideoPlayer video={video} user={null} />);
    const player = document.querySelector('video')!;
    const at = (second: number) => {
      Object.defineProperty(player, 'currentTime', { value: second, configurable: true });
      fireEvent.timeUpdate(player);
    };

    fireEvent.play(player);
    for (let second = 0; second <= 12; second++) at(second); // 12 s watched -> one progress at 10 s
    fireEvent.seeking(player);
    at(50); // skipping ahead doesn't count
    fireEvent.pause(player);
    await settle();
    unmount(); // leaving the page sends the last progress
    await settle();

    const sent = analytics();
    expect(sent[0]).toEqual({
      path: 'play',
      body: expect.objectContaining({ videoId: 42, source: 'search', query: 'gatos' }),
    });
    const progress = sent.filter((call) => call.path === 'progress').map((call) => call.body);
    expect(progress.length).toBeGreaterThanOrEqual(2);
    expect(progress.at(-1)).toEqual(expect.objectContaining({ playId: 7, watched: 12, position: 12 }));
  });

  it('the player sends nothing without consent', async () => {
    setConsent('denied');
    render(<VideoPlayer video={video} user={null} />);
    const player = document.querySelector('video')!;
    fireEvent.play(player);
    fireEvent.pause(player);
    await settle();
    expect(analytics()).toEqual([]);
  });

  it('the video card counts an impression when it is shown', async () => {
    jest.useFakeTimers();
    setConsent('granted');
    render(
      <>
        <VideoCard video={video} onSelect={jest.fn()} onAction={jest.fn()} selectedActions={[]} />
        <VideoCard
          video={{ ...video, id: '43', title: 'Otro' }}
          onSelect={jest.fn()}
          onAction={jest.fn()}
          selectedActions={[]}
        />
      </>
    );
    expect(screen.getByRole('button', { name: 'Ver Mi vídeo' })).toBeInTheDocument();
    act(() => jest.advanceTimersByTime(1000));
    jest.useRealTimers();
    expect(analytics()).toEqual([
      { path: 'events', body: { type: 'impression', videoIds: [42, 43], viewerKey: expect.any(String) } },
    ]);
  });
});
