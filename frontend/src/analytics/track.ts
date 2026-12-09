import { getEnv } from '../utils/Env';

// Sends analytics events to the backend, only if the user accepted the cookies banner (RGPD)
const CONSENT = 'protube-analytics-consent';
const KEY = 'protube-viewer-key';
export const CONSENT_EVENT = 'protube-consent';

export type Consent = 'granted' | 'denied' | null;
export type EventType = 'impression' | 'click' | 'like' | 'unlike' | 'subscribe' | 'unsubscribe' | 'share';
type Source = { source: string; query?: string };

export function getConsent(): Consent {
  try {
    const value = localStorage.getItem(CONSENT);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return 'denied';
  }
}

export function setConsent(value: Consent) {
  try {
    if (value) localStorage.setItem(CONSENT, value);
    else localStorage.removeItem(CONSENT);
    if (value !== 'granted') localStorage.removeItem(KEY);
  } catch {
    // no localStorage (private mode) -> we just don't track
  }
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

const uuid = () =>
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)
  );

function viewerKey(): string | null {
  if (getConsent() !== 'granted') return null;
  let key = localStorage.getItem(KEY);
  if (!key) {
    key = uuid();
    localStorage.setItem(KEY, key);
  }
  return key;
}

// studio previews have uuid ids, only catalogue videos count
const numeric = (id: string) => (/^\d+$/.test(id) ? Number(id) : null);

async function post<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const response = await fetch(`${getEnv().API_BASE_URL}/analytics/${path}`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true, // so the last progress gets sent when closing the tab
      headers: { 'Content-Type': 'application/json', 'X-Protube-Request': '1' },
      body: JSON.stringify(body),
    });
    return response.ok && response.status !== 204 ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

export function track(type: EventType, ...videoIds: string[]) {
  const key = viewerKey();
  const ids = videoIds.map(numeric).filter((id): id is number => id !== null);
  if (key && ids.length) void post('events', { type, videoIds: ids, viewerKey: key });
}

const impressions = new Set<string>();
let impressionTimer: ReturnType<typeof setTimeout> | undefined;

export function impression(videoId: string) {
  if (getConsent() !== 'granted' || numeric(videoId) === null) return;
  impressions.add(videoId);
  clearTimeout(impressionTimer);
  impressionTimer = setTimeout(() => {
    track('impression', ...impressions);
    impressions.clear();
  }, 1000);
}

const SOURCES: Record<string, string> = {
  '/': 'home',
  '/search': 'search',
  '/subscriptions': 'subscriptions',
  '/playlist': 'playlists',
  '/playlists': 'playlists',
  '/channel': 'channel',
  '/profile-public': 'channel',
};
let pendingSource: Source | null = null;

// remember where the user clicked the video from (traffic source)
export function noteSource(route: string, query?: string | null, source?: string) {
  pendingSource = { source: source ?? SOURCES[route] ?? 'other', query: query ?? undefined };
}

function takeSource(): Source {
  const source = pendingSource ?? {
    source: document.referrer && !document.referrer.startsWith(window.location.origin) ? 'external' : 'direct',
  };
  pendingSource = null;
  return source;
}

// one per video page. Counts the time really watched (skipping ahead doesn't count) and sends it every 10s,
// on pause/end and when leaving the page
export function playbackTracker(videoId: string) {
  let playId: Promise<number | null> | null = null;
  let key: string | null = null;
  let watched = 0;
  let position = 0;
  let last: number | null = null;
  let sent = 0;

  const flush = () =>
    void playId?.then((id) => {
      if (id !== null && watched > 0) void post('progress', { playId: id, viewerKey: key, position, watched });
    });

  return {
    flush,
    play() {
      if (playId) return;
      key = viewerKey();
      const id = numeric(videoId);
      playId =
        key && id !== null
          ? post<{ playId: number | null }>('play', {
              videoId: id,
              viewerKey: key,
              language: navigator.language,
              ...takeSource(),
            }).then((response) => response?.playId ?? null)
          : Promise.resolve(null);
    },
    time(seconds: number) {
      if (last !== null && seconds > last && seconds - last < 2) {
        watched += seconds - last;
        position = Math.max(position, seconds);
      }
      last = seconds;
      if (watched - sent >= 10) {
        sent = watched;
        flush();
      }
    },
    seek() {
      last = null;
    },
  };
}
