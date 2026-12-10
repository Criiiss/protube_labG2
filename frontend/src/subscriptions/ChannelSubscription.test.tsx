import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChannelSubscription } from './ChannelSubscription';
import * as api from './api';
import { ApiError } from '../auth/api';
import { deferred } from '../../test-support/profileFixtures';
import type { SubscriptionState } from './api';
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  subscriptionState: jest.fn(),
  changeSubscription: jest.fn(),
}));
const state: SubscriptionState = { subscribersCount: 12, subscribed: false, ownChannel: false, authenticated: true };
beforeEach(() => {
  jest.resetAllMocks();
  window.location.hash = '';
  jest.mocked(api.subscriptionState).mockResolvedValue(state);
});

it('loads the real counter, subscribes and unsubscribes with pending state', async () => {
  const pending = deferred<SubscriptionState>();
  render(<ChannelSubscription username="owner" />);
  expect(screen.getByText('—')).toBeInTheDocument();
  await screen.findByRole('button', { name: 'Suscribirse' });
  jest.mocked(api.changeSubscription).mockReturnValueOnce(pending.promise);
  fireEvent.click(screen.getByRole('button', { name: 'Suscribirse' }));
  expect(screen.getByRole('button', { name: 'Un momento…' })).toBeDisabled();
  await act(async () => {
    pending.resolve({ ...state, subscribed: true, subscribersCount: 13 });
    await pending.promise;
  });
  expect(screen.getByText('13')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Cancelar suscripción' })).toHaveAttribute('aria-pressed', 'true');
  jest.mocked(api.changeSubscription).mockResolvedValue(state);
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar suscripción' }));
  await screen.findByRole('button', { name: 'Suscribirse' });
  expect(api.changeSubscription).toHaveBeenLastCalledWith('owner', false);
});

it('hides the action on the owner channel and redirects guests to login', async () => {
  jest.mocked(api.subscriptionState).mockResolvedValueOnce({ ...state, ownChannel: true });
  const view = render(<ChannelSubscription username="self" />);
  await screen.findByText('12');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  jest.mocked(api.subscriptionState).mockResolvedValueOnce({ ...state, authenticated: false });
  view.rerender(<ChannelSubscription username="other" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Suscribirse' }));
  expect(window.location.hash).toContain('#/login?redirect=');
  expect(api.changeSubscription).not.toHaveBeenCalled();
});

it.each([new Error('Server error'), 'offline', new ApiError('Expired', 401)])(
  'handles failed mutations: %s',
  async (failure) => {
    jest.mocked(api.changeSubscription).mockRejectedValue(failure);
    render(<ChannelSubscription username="owner" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Suscribirse' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Suscribirse' })).toBeEnabled());
    if (failure instanceof ApiError) expect(window.location.hash).toContain('#/login');
    else
      expect(screen.getByRole('alert')).toHaveTextContent(
        failure instanceof Error ? failure.message : 'No se pudo actualizar la suscripción.'
      );
    expect(screen.getByText('12')).toBeInTheDocument();
  }
);

it('recovers counter failures and updates on focus or subscription changes', async () => {
  jest.mocked(api.subscriptionState).mockRejectedValueOnce(new Error('offline'));
  render(<ChannelSubscription username="owner" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar');
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(screen.getByText('12')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  jest.mocked(api.subscriptionState).mockResolvedValueOnce({ ...state, subscribersCount: 14 });
  await act(async () => window.dispatchEvent(new Event(api.changedEvent)));
  expect(screen.getByText('14')).toBeInTheDocument();
});

it('refreshes the counter periodically to include subscriptions from other users', async () => {
  jest.useFakeTimers();
  try {
    const view = render(<ChannelSubscription username="owner" />);
    await act(async () => {});
    jest.mocked(api.subscriptionState).mockResolvedValue({ ...state, subscribersCount: 20 });
    await act(async () => jest.advanceTimersByTime(30000));
    expect(screen.getByText('20')).toBeInTheDocument();
    view.unmount();
    const calls = jest.mocked(api.subscriptionState).mock.calls.length;
    await act(async () => jest.advanceTimersByTime(30000));
    expect(api.subscriptionState).toHaveBeenCalledTimes(calls);
  } finally {
    jest.useRealTimers();
  }
});

it.each(['resolve', 'reject'] as const)(
  'ignores stale requests that %s after changing channels or unmounting',
  async (completion) => {
    const pending = deferred<SubscriptionState>();
    jest.mocked(api.subscriptionState).mockReturnValueOnce(pending.promise);
    const view = render(<ChannelSubscription username="old" />);
    view.rerender(<ChannelSubscription username="new" />);
    await screen.findByText('12');
    await act(async () => {
      if (completion === 'resolve') pending.resolve({ ...state, subscribersCount: 999 });
      else pending.reject('offline');
      await pending.promise.catch(() => undefined);
    });
    expect(screen.getByText('12')).toBeInTheDocument();
    view.unmount();
    const count = jest.mocked(api.subscriptionState).mock.calls.length;
    await act(async () => window.dispatchEvent(new Event(api.changedEvent)));
    expect(api.subscriptionState).toHaveBeenCalledTimes(count);
  }
);
