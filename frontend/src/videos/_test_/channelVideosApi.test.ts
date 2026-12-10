import { getMyChannelVideos, getPublicChannelVideos } from '../channelVideosApi.ts';
import { getEnv } from '../../utils/Env.ts';

jest.mock('../../utils/Env.ts', () => {
  const env = { API_BASE_URL: 'http://api.test/api', BASE_URL: '/', PROFILE_DEMO: false };
  return { getEnv: () => env };
});

const env = getEnv();

describe('channelVideosApi', () => {
  beforeEach(() => {
    fetchMock.resetMocks();
    env.API_BASE_URL = 'http://api.test/api';
    env.PROFILE_DEMO = false;
  });

  it('loads public channel videos', async () => {
    fetchMock.mockResponseOnce(JSON.stringify([{ id: '1' }]));
    await expect(getPublicChannelVideos(4)).resolves.toEqual([{ id: '1' }]);
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/profiles/4/videos', expect.anything());
  });

  it.each([
    ['published', 'PUBLISHED'],
    ['scheduled', 'SCHEDULED'],
    ['archived', 'ARCHIVED'],
    ['drafts', 'DRAFT'],
  ] as const)('loads %s videos with its backend status', async (tab, status) => {
    fetchMock.mockResponseOnce(JSON.stringify([]));
    await getMyChannelVideos(4, tab);
    expect(fetchMock.mock.calls[0][0]).toContain(`userId=4&status=${status}`);
  });

  it('works with the relative API URL of the Docker build', async () => {
    env.API_BASE_URL = '/api';
    fetchMock.mockResponseOnce(JSON.stringify([]));
    await expect(getMyChannelVideos(4, 'drafts')).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/profiles/me/videos?userId=4&status=DRAFT');
  });

  it('returns the server error message', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ message: 'Error de vídeos' }), { status: 500 });
    await expect(getPublicChannelVideos(4)).rejects.toThrow('Error de vídeos');
  });

  it('sends cookies and the required request header', async () => {
    fetchMock.mockResponseOnce('[]');
    await getPublicChannelVideos(4);
    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/profiles/4/videos', {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Protube-Request': '1' },
    });
  });

  it.each(['invalid JSON', '{}', '{"message":""}'])('uses a fallback error for %s', async (body) => {
    fetchMock.mockResponseOnce(body, { status: 500 });
    await expect(getMyChannelVideos(4, 'drafts')).rejects.toThrow('No se pudieron cargar los vídeos.');
  });

  it('propagates network failures', async () => {
    fetchMock.mockRejectOnce(new Error('offline'));
    await expect(getPublicChannelVideos(4)).rejects.toThrow('offline');
  });

  it('returns demo videos without making HTTP requests', async () => {
    env.PROFILE_DEMO = true;
    const videos = await getPublicChannelVideos(4);
    expect(videos).toHaveLength(2);
    expect(videos[0]).toMatchObject({ id: 'demo-public-1', thumbnail: '/dog.png' });
    await expect(getMyChannelVideos(4, 'published')).resolves.toEqual(videos);
    await expect(getMyChannelVideos(4, 'drafts')).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
