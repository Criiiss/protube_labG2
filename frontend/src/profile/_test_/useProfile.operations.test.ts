import { act, renderHook, waitFor } from '@testing-library/react';
import { useProfile } from '../useProfile';
import * as api from '../profileApi';
import { deferred, profile } from '../../../test-support/profileFixtures';
import type { MyProfile } from '../types';

jest.mock('../profileApi');
const requests = jest.mocked(api);
const data = { displayName: 'New', biography: null, avatarUrl: null, bannerUrl: null };
const operations = [
  ['saveProfile', () => requests.updateProfile, data],
  ['saveUsername', () => requests.changeUsername, { username: 'new_name' }],
  ['deleteAvatar', () => requests.removeAvatar, undefined],
  ['deleteBanner', () => requests.removeBanner, undefined],
] as const;

beforeEach(() => {
  jest.resetAllMocks();
  requests.getMyProfile.mockResolvedValue(profile);
  requests.getPublicProfile.mockResolvedValue(profile);
});

async function loaded(owner = true) {
  const hook = renderHook(() => useProfile(owner ? { userId: 1 } : { username: 'owner' }));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

it.each(operations)('%s updates the profile and tracks the pending request', async (method, getRequest, argument) => {
  const pending = deferred<MyProfile>();
  const request = getRequest();
  request.mockReturnValue(pending.promise);
  const hook = await loaded();
  let operation!: Promise<void>;
  act(() => {
    switch (method) {
      case 'saveProfile':
        operation = hook.result.current.saveProfile(data);
        break;
      case 'saveUsername':
        operation = hook.result.current.saveUsername({ username: 'new_name' });
        break;
      case 'deleteAvatar':
        operation = hook.result.current.deleteAvatar();
        break;
      case 'deleteBanner':
        operation = hook.result.current.deleteBanner();
        break;
    }
  });
  expect(hook.result.current.saving).toBe(true);
  if (argument) expect(request).toHaveBeenCalledWith(1, argument);
  else expect(request).toHaveBeenCalledWith(1);
  const updated = { ...profile, displayName: 'Saved', avatarUrl: null, bannerUrl: null };
  await act(async () => {
    pending.resolve(updated);
    await operation;
  });
  expect(hook.result.current.profile).toEqual(updated);
  expect(hook.result.current.saving).toBe(false);
  expect(hook.result.current.error).toBeNull();
});

it.each(operations)('%s rejects non-owner requests before calling the API', async (method, getRequest) => {
  const hook = await loaded(false);
  await expect(
    method === 'saveProfile'
      ? hook.result.current.saveProfile(data)
      : method === 'saveUsername'
        ? hook.result.current.saveUsername({ username: 'new' })
        : hook.result.current[method]()
  ).rejects.toThrow('propietario');
  expect(getRequest()).not.toHaveBeenCalled();
});

it.each(operations)('%s reports failures, retains the profile and recovers', async (method, getRequest) => {
  getRequest().mockRejectedValueOnce(new Error('Server error')).mockResolvedValue(profile);
  const hook = await loaded();
  const run = () =>
    method === 'saveProfile'
      ? hook.result.current.saveProfile(data)
      : method === 'saveUsername'
        ? hook.result.current.saveUsername({ username: 'new' })
        : hook.result.current[method]();
  await act(async () => {
    await expect(run()).rejects.toThrow('Server error');
  });
  expect(hook.result.current.error).toBe('Server error');
  expect(hook.result.current.profile).toEqual(profile);
  expect(hook.result.current.saving).toBe(false);
  await act(async () => {
    await run();
  });
  expect(hook.result.current.error).toBeNull();
});

it.each([new Error(''), 'offline'])('uses a fallback for errors without a message: %s', async (failure) => {
  requests.getMyProfile.mockRejectedValueOnce(failure);
  const hook = await loaded();
  expect(hook.result.current.error).toBe('No se ha podido completar la operación');
  await act(async () => {
    await hook.result.current.refresh();
  });
  expect(hook.result.current.profile).toEqual(profile);
  expect(hook.result.current.error).toBeNull();
});

it('reloads a profile when the requested owner changes', async () => {
  const hook = renderHook(({ userId }) => useProfile({ userId }), { initialProps: { userId: 1 } });
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  hook.rerender({ userId: 2 });
  await waitFor(() => expect(requests.getMyProfile).toHaveBeenLastCalledWith(2));
});
