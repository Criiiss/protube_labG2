import { getConsent, impression, noteSource, playbackTracker, setConsent, track } from '../track';

const calls = () =>
  fetchMock.mock.calls.map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init?.body)) }));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('analytics tracking', () => {
  beforeEach(() => {
    fetchMock.resetMocks();
    localStorage.clear();
  });

  it('sends nothing until the visitor accepts', async () => {
    expect(getConsent()).toBeNull();
    track('like', '5');
    impression('5');
    playbackTracker('5').play();
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();

    setConsent('denied');
    track('like', '5');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps a random viewer key only while consent is granted', () => {
    const listener = jest.fn();
    window.addEventListener('protube-consent', listener);
    setConsent('granted');
    track('subscribe', '7', 'studio-id');
    const key = localStorage.getItem('protube-viewer-key');
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(calls()).toEqual([
      { url: 'other/analytics/events', body: { type: 'subscribe', videoIds: [7], viewerKey: key } },
    ]);

    setConsent(null);
    expect(getConsent()).toBeNull();
    expect(localStorage.getItem('protube-viewer-key')).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    window.removeEventListener('protube-consent', listener);
  });

  it('ignores videos without a catalogue id', () => {
    setConsent('granted');
    track('share', 'f3b0c442-98fc-4c1c-b2a1-000000000000');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends impressions in one batch', () => {
    jest.useFakeTimers();
    setConsent('granted');
    impression('1');
    impression('2');
    impression('1');
    impression('demo-1');
    expect(fetchMock).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(calls()[0].body).toMatchObject({ type: 'impression', videoIds: [1, 2] });
    jest.useRealTimers();
  });

  it('starts a play with its traffic source and reports the time really watched', async () => {
    setConsent('granted');
    fetchMock.mockResponseOnce(JSON.stringify({ playId: 9 }));
    noteSource('/search', 'jazz');
    const play = playbackTracker('3');
    play.play();
    play.play(); // only the first play starts it
    for (let second = 0; second <= 10; second++) play.time(second);
    await settle();
    play.seek();
    play.time(60); // jumping ahead is not watching
    play.flush();
    await settle();

    const sent = calls();
    expect(sent[0]).toEqual({
      url: 'other/analytics/play',
      body: {
        videoId: 3,
        viewerKey: expect.any(String),
        language: navigator.language,
        source: 'search',
        query: 'jazz',
      },
    });
    expect(sent.slice(1).map((call) => call.body)).toEqual([
      { playId: 9, viewerKey: sent[0].body.viewerKey, position: 10, watched: 10 },
      { playId: 9, viewerKey: sent[0].body.viewerKey, position: 10, watched: 10 },
    ]);
  });

  it('uses the given source, or direct when the video is opened from a link', async () => {
    setConsent('granted');
    fetchMock.mockResponse(JSON.stringify({ playId: null }));
    noteSource('/', null, 'recommended');
    playbackTracker('4').play();
    playbackTracker('4').play();
    await settle();
    expect(calls().map((call) => call.body.source)).toEqual(['recommended', 'direct']);
  });

  it('sends no progress when the play was not recorded', async () => {
    setConsent('granted');
    fetchMock.mockResponseOnce(JSON.stringify({ playId: null }));
    const play = playbackTracker('4');
    play.play();
    play.time(0);
    play.time(1);
    play.flush();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('never throws when the backend is down', async () => {
    setConsent('granted');
    fetchMock.mockRejectOnce(new Error('offline'));
    const play = playbackTracker('4');
    play.play();
    play.flush();
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
