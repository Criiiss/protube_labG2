import { act, renderHook, waitFor } from '@testing-library/react';
import { useChannelVideos } from '../useChannelVideos';
import { getMyChannelVideos, getPublicChannelVideos } from '../channelVideosApi';
import type { VideoTab } from '../channelVideosApi';
import type { Video } from '../../data/home';
import { deferred, video } from '../../../test-support/videoFixtures';

jest.mock('../channelVideosApi');
const publicVideos = jest.mocked(getPublicChannelVideos);
const myVideos = jest.mocked(getMyChannelVideos);

beforeEach(() => {
  jest.resetAllMocks();
  publicVideos.mockResolvedValue([video]);
  myVideos.mockResolvedValue([]);
});

it('loads public videos by default', async () => {
  const hook = renderHook(() => useChannelVideos(1));
  expect(hook.result.current).toEqual({ videos: [], loading: true, error: null });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.videos).toEqual([video]);
  expect(publicVideos).toHaveBeenCalledWith(1);
  expect(myVideos).not.toHaveBeenCalled();
});

it.each(['published', 'scheduled', 'archived', 'drafts'] as const)('loads the owner tab %s', async (tab) => {
  const hook = renderHook(() => useChannelVideos(2, tab, true));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(myVideos).toHaveBeenCalledWith(2, tab);
  expect(publicVideos).not.toHaveBeenCalled();
});

it.each([
  [false, 'published'],
  [false, 'drafts'],
] as const)('uses public data for owner=%s tab=%s', async (owner, tab) => {
  const hook = renderHook(() => useChannelVideos(2, tab, owner));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(publicVideos).toHaveBeenCalledWith(2);
  expect(myVideos).not.toHaveBeenCalled();
});

it.each([new Error('Server error'), 'offline'])('reports request failures: %s', async (failure) => {
  publicVideos.mockRejectedValue(failure);
  const hook = renderHook(() => useChannelVideos(1));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.error).toBe(
    failure instanceof Error ? failure.message : 'No se pudieron cargar los vídeos.'
  );
  expect(hook.result.current.videos).toEqual([]);
});

it('clears stale errors and data when changing user, tab or ownership', async () => {
  publicVideos.mockRejectedValueOnce(new Error('old error'));
  const pending = deferred<Video[]>();
  const hook = renderHook(({ id, tab, owner }) => useChannelVideos(id, tab, owner), {
    initialProps: { id: 1, tab: 'published' as VideoTab, owner: false },
  });
  await waitFor(() => expect(hook.result.current.error).toBe('old error'));
  publicVideos.mockReturnValueOnce(pending.promise);
  hook.rerender({ id: 2, tab: 'published', owner: false });
  expect(hook.result.current).toEqual({ videos: [], loading: true, error: null });
  await act(async () => {
    pending.resolve([video]);
    await pending.promise;
  });
  expect(hook.result.current.videos).toEqual([video]);
  hook.rerender({ id: 2, tab: 'archived', owner: true });
  expect(hook.result.current.videos).toEqual([]);
  await waitFor(() => expect(myVideos).toHaveBeenCalledWith(2, 'archived'));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
});

it.each(['resolve', 'reject'] as const)('ignores a stale request that later %ss', async (completion) => {
  const old = deferred<Video[]>();
  const current = deferred<Video[]>();
  publicVideos.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  const hook = renderHook(({ id }) => useChannelVideos(id), { initialProps: { id: 1 } });
  hook.rerender({ id: 2 });
  await act(async () => {
    if (completion === 'resolve') old.resolve([video]);
    else old.reject(new Error('stale'));
    await old.promise.catch(() => undefined);
  });
  expect(hook.result.current).toEqual({ videos: [], loading: true, error: null });
  await act(async () => {
    current.resolve([]);
    await current.promise;
  });
  expect(hook.result.current).toEqual({ videos: [], loading: false, error: null });
});

it('ignores results after unmounting', async () => {
  const pending = deferred<Video[]>();
  publicVideos.mockReturnValue(pending.promise);
  const hook = renderHook(() => useChannelVideos(1));
  hook.unmount();
  await act(async () => {
    pending.resolve([video]);
    await pending.promise;
  });
  expect(hook.result.current.videos).toEqual([]);
});
