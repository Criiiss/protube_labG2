import { useEffect, useState } from 'react';
import { ApiError } from '../auth/api';
import { changedEvent, changeSubscription, subscriptionState } from './api';
import type { SubscriptionState } from './api';

export function ChannelSubscription({ username }: { username: string }) {
  const [state, setState] = useState<SubscriptionState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let request = 0;
    setState(undefined);
    setError('');
    const refresh = async () => {
      const current = ++request;
      try {
        const data = await subscriptionState(username);
        if (active && current === request) {
          setState(data);
          setError('');
        }
      } catch {
        if (active && current === request) setError('No se pudo cargar el contador de suscriptores.');
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    window.addEventListener(changedEvent, refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener(changedEvent, refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [username]);
  const login = () => {
    window.location.hash = `/login?redirect=${encodeURIComponent(`/profile-public?username=${encodeURIComponent(username)}`)}`;
  };
  async function toggle(current: SubscriptionState) {
    if (!current.authenticated) {
      login();
      return;
    }
    setBusy(true);
    setError('');
    try {
      setState(await changeSubscription(username, !current.subscribed));
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) login();
      else setError(failure instanceof Error ? failure.message : 'No se pudo actualizar la suscripción.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-stat">
      <strong>
        {state
          ? new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 }).format(
              state.subscribersCount
            )
          : '—'}
      </strong>
      <span>suscriptores</span>
      {state && !state.ownChannel && (
        <button
          className="profile-primary-button"
          type="button"
          disabled={busy}
          aria-pressed={state.subscribed}
          onClick={() => void toggle(state)}
        >
          {busy ? 'Un momento…' : state.subscribed ? 'Cancelar suscripción' : 'Suscribirse'}
        </button>
      )}
      {error && (
        <small className="field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
