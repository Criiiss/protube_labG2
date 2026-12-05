import { act, renderHook, waitFor } from '@testing-library/react';
import { useSubscriptions } from './useSubscriptions';
import { changedEvent, importLegacySubscriptions, listSubscriptions } from './api';
import { deferred } from '../../test-support/profileFixtures';
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  listSubscriptions: jest.fn(),
  importLegacySubscriptions: jest.fn(),
}));
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(listSubscriptions).mockResolvedValue(['owner']);
  jest.mocked(importLegacySubscriptions).mockResolvedValue(undefined);
});

it('loads the server list, refreshes and clears it on logout', async () => {
  const hook = renderHook(({ id }: { id?: number }) => useSubscriptions(id), { initialProps: { id: 1 } });
  await waitFor(() => expect(hook.result.current).toEqual(['owner']));
  jest.mocked(listSubscriptions).mockResolvedValue([]);
  await act(async () => window.dispatchEvent(new Event(changedEvent)));
  expect(hook.result.current).toEqual([]);
  await act(async () => window.dispatchEvent(new Event('focus')));
  hook.rerender({ id: undefined });
  expect(hook.result.current).toEqual([]);
});
it('does not load a guest list and reports failures as an empty list', async () => {
  const guest = renderHook(() => useSubscriptions());
  expect(guest.result.current).toEqual([]);
  expect(listSubscriptions).not.toHaveBeenCalled();
  jest.mocked(listSubscriptions).mockRejectedValue('offline');
  const user = renderHook(() => useSubscriptions(1));
  await act(async () => {});
  expect(user.result.current).toEqual([]);
});
it.each(['resolve', 'reject'] as const)(
  'does not leak another account list when stale requests %s',
  async (completion) => {
    const pending = deferred<string[]>();
    jest.mocked(listSubscriptions).mockReturnValueOnce(pending.promise);
    const hook = renderHook(({ id }) => useSubscriptions(id), { initialProps: { id: 1 } });
    await waitFor(() => expect(listSubscriptions).toHaveBeenCalledTimes(1));
    hook.rerender({ id: 2 });
    await waitFor(() => expect(hook.result.current).toEqual(['owner']));
    await act(async () => {
      if (completion === 'resolve') pending.resolve(['wrong-account']);
      else pending.reject('offline');
      await pending.promise.catch(() => undefined);
    });
    expect(hook.result.current).toEqual(['owner']);
    hook.unmount();
    const calls = jest.mocked(listSubscriptions).mock.calls.length;
    await act(async () => window.dispatchEvent(new Event(changedEvent)));
    expect(listSubscriptions).toHaveBeenCalledTimes(calls);
  }
);

it('keeps the server list available when importing legacy subscriptions fails', async () => {
  jest.mocked(importLegacySubscriptions).mockRejectedValueOnce('offline');
  const hook = renderHook(() => useSubscriptions(1));
  await waitFor(() => expect(hook.result.current).toEqual(['owner']));
});

it('stops importing when the account changes before migration completes', async () => {
  const pending = deferred<void>();
  let isActive!: () => boolean;
  jest.mocked(importLegacySubscriptions).mockImplementationOnce((_userId, active) => {
    isActive = active!;
    return pending.promise;
  });
  const hook = renderHook(() => useSubscriptions(1));
  expect(isActive()).toBe(true);
  hook.unmount();
  expect(isActive()).toBe(false);
  await act(async () => {
    pending.resolve();
    await pending.promise;
  });
  expect(listSubscriptions).not.toHaveBeenCalled();
});
