import type { Video } from '../data/home';
import { getEnv } from '../utils/Env';

export type VideoTab = 'published' | 'scheduled' | 'archived' | 'drafts';

const isDemoMode = (): boolean => getEnv().PROFILE_DEMO;

const DEMO_CHANNEL_VIDEOS: Video[] = [
  {
    id: 'demo-public-1',
    title: 'Vídeo público del canal',
    channel: 'protube_creator',
    views: '120 visualizaciones',
    published: 'hace 2 días',
    duration: '2:15',
    categoryId: 'all',
    thumbnail: `${getEnv().BASE_URL}dog.png`,
    viewCount: 120,
    createdAt: '2026-10-30T10:00:00Z',
  },
  {
    id: 'demo-public-2',
    title: 'Otro vídeo publicado',
    channel: 'protube_creator',
    views: '45 visualizaciones',
    published: 'hace 5 días',
    duration: '4:30',
    categoryId: 'all',
    thumbnail: `${getEnv().BASE_URL}dog.png`,
    viewCount: 45,
    createdAt: '2026-10-27T10:00:00Z',
  },
];

const requestVideos = async (url: string): Promise<Video[]> => {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Protube-Request': '1',
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message || 'No se pudieron cargar los vídeos.');
  }
  return data as Video[];
};

export async function getPublicChannelVideos(userId: number): Promise<Video[]> {
  if (isDemoMode()) {
    return DEMO_CHANNEL_VIDEOS;
  }

  return requestVideos(`${getEnv().API_BASE_URL}/profiles/${userId}/videos`);
}

export async function getMyChannelVideos(userId: number, tab: VideoTab): Promise<Video[]> {
  if (isDemoMode()) {
    return tab === 'published' ? DEMO_CHANNEL_VIDEOS : [];
  }

  const statusByTab: Record<VideoTab, string> = {
    published: 'PUBLISHED',
    scheduled: 'SCHEDULED',
    archived: 'ARCHIVED',
    drafts: 'DRAFT',
  };
  const status = statusByTab[tab];
  const query = new URLSearchParams({ userId: String(userId), status });
  return requestVideos(`${getEnv().API_BASE_URL}/profiles/me/videos?${query}`);
}
