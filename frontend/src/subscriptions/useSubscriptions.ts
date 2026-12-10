import { useEffect, useState } from 'react';
import { changedEvent, importLegacySubscriptions, listSubscriptions } from './api';

export function useSubscriptions(userId?: number) {
  const [state, setState] = useState<{ userId?: number; channels: string[] }>({ channels: [] });
  useEffect(() => {
    let active = true;
    let request = 0;
    const refresh = async () => {
      const current = ++request;
      if (userId === undefined) {
        setState({ channels: [] });
        return;
      }
      await importLegacySubscriptions(userId, () => active).catch(() => {});
      if (!active) return;
      try {
        const channels = await listSubscriptions();
        if (active && current === request) setState({ userId, channels });
      } catch {
        if (active && current === request) setState({ userId, channels: [] });
      }
    };
    void refresh();
    window.addEventListener(changedEvent, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener(changedEvent, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);
  return state.userId === userId ? state.channels : [];
}
