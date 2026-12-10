import { api, ApiError } from '../auth/api';

export interface SubscriptionState {
  subscribersCount: number;
  subscribed: boolean;
  ownChannel: boolean;
  authenticated: boolean;
}
export const changedEvent = 'protube-subscriptions-changed';
export const listSubscriptions = () => api<string[]>('/subscriptions');
export const subscriptionState = (username: string) =>
  api<SubscriptionState>(`/subscriptions/channels/${encodeURIComponent(username)}`);
export async function changeSubscription(username: string, subscribed: boolean) {
  const state = await api<SubscriptionState>(
    `/subscriptions/channels/${encodeURIComponent(username)}`,
    undefined,
    subscribed ? 'PUT' : 'DELETE'
  );
  window.dispatchEvent(new Event(changedEvent));
  return state;
}

/** Preserve this user's subscriptions from versions that only stored them in this browser. */
export async function importLegacySubscriptions(userId: number, active = () => true) {
  const marker = `protube-subscriptions-imported-${userId}`;
  let channels: string[];
  let imported: Set<string>;
  try {
    const library = JSON.parse(localStorage.getItem(`protube-library-${userId}`) || '{}');
    const completed = JSON.parse(localStorage.getItem(marker) || '[]');
    imported = new Set(Array.isArray(completed) ? completed : []);
    channels = Array.isArray(library.subscriptions)
      ? [...new Set<string>(library.subscriptions.filter((name: unknown) => typeof name === 'string'))]
      : [];
    localStorage.setItem(marker, JSON.stringify([...imported]));
  } catch {
    return;
  }
  let changed = false;
  for (const channel of channels) {
    if (!active()) return;
    if (imported.has(channel)) continue;
    try {
      await api(`/subscriptions/channels/${encodeURIComponent(channel)}`, undefined, 'PUT');
      changed = true;
    } catch (error) {
      if (!(error instanceof ApiError) || ![400, 404].includes(error.status)) throw error;
    }
    imported.add(channel);
    localStorage.setItem(marker, JSON.stringify([...imported]));
  }
  if (changed) window.dispatchEvent(new Event(changedEvent));
}
