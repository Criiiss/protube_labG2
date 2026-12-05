import { api, ApiError } from '../auth/api';
import {
  changeSubscription,
  changedEvent,
  importLegacySubscriptions,
  listSubscriptions,
  subscriptionState,
} from './api';
jest.mock('../auth/api', () => ({ ...jest.requireActual('../auth/api'), api: jest.fn() }));
beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
});

it('loads the subscriber list and encodes channel names', async () => {
  jest.mocked(api).mockResolvedValue(['owner']);
  await expect(listSubscriptions()).resolves.toEqual(['owner']);
  expect(api).toHaveBeenCalledWith('/subscriptions');
  await subscriptionState('a/b & c');
  expect(api).toHaveBeenLastCalledWith('/subscriptions/channels/a%2Fb%20%26%20c');
});
it.each([true, false])('persists subscription=%s and announces the change', async (subscribe) => {
  const listener = jest.fn();
  window.addEventListener(changedEvent, listener);
  const state = { subscribersCount: 1, subscribed: subscribe };
  jest.mocked(api).mockResolvedValue(state);
  await expect(changeSubscription('owner', subscribe)).resolves.toBe(state);
  expect(api).toHaveBeenCalledWith('/subscriptions/channels/owner', undefined, subscribe ? 'PUT' : 'DELETE');
  expect(listener).toHaveBeenCalledTimes(1);
  window.removeEventListener(changedEvent, listener);
});
it('does not announce changes that the server rejected', async () => {
  const listener = jest.fn();
  window.addEventListener(changedEvent, listener);
  jest.mocked(api).mockRejectedValue(new Error('failed'));
  await expect(changeSubscription('owner', true)).rejects.toThrow('failed');
  expect(listener).not.toHaveBeenCalled();
  window.removeEventListener(changedEvent, listener);
});

it('imports old browser subscriptions once without duplicating them or restoring unsubscribed channels', async () => {
  localStorage.setItem('protube-library-1', JSON.stringify({ subscriptions: ['one', 'one', 5, 'two'] }));
  jest.mocked(api).mockResolvedValue({});
  await importLegacySubscriptions(1);
  expect(api).toHaveBeenCalledTimes(2);
  expect(api).toHaveBeenCalledWith('/subscriptions/channels/one', undefined, 'PUT');
  await importLegacySubscriptions(1);
  expect(api).toHaveBeenCalledTimes(2);
});
it.each([400, 404])('skips missing channels or the owner channel during import: %s', async (status) => {
  localStorage.setItem('protube-library-1', JSON.stringify({ subscriptions: ['old'] }));
  jest.mocked(api).mockRejectedValue(new ApiError('Unavailable', status));
  await expect(importLegacySubscriptions(1)).resolves.toBeUndefined();
  await importLegacySubscriptions(1);
  expect(api).toHaveBeenCalledTimes(1);
});
it('retries failed imports and still handles an invalid marker', async () => {
  localStorage.setItem('protube-library-1', JSON.stringify({ subscriptions: ['old'] }));
  localStorage.setItem('protube-subscriptions-imported-1', '{}');
  jest
    .mocked(api)
    .mockRejectedValueOnce(new Error('offline'))
    .mockRejectedValueOnce(new ApiError('Offline', 503))
    .mockResolvedValue({});
  await expect(importLegacySubscriptions(1)).rejects.toThrow('offline');
  await expect(importLegacySubscriptions(1)).rejects.toThrow('Offline');
  await importLegacySubscriptions(1);
  expect(api).toHaveBeenCalledTimes(3);
});
it('ignores malformed browser storage and absent legacy lists', async () => {
  await importLegacySubscriptions(1);
  localStorage.setItem('protube-library-1', 'invalid');
  await importLegacySubscriptions(1);
  expect(api).not.toHaveBeenCalled();
});

it('does not import another account preferences after logout', async () => {
  localStorage.setItem('protube-library-1', JSON.stringify({ subscriptions: ['one', 'two'] }));
  let active = true;
  jest.mocked(api).mockImplementation(async () => {
    active = false;
    return {};
  });
  await importLegacySubscriptions(1, () => active);
  expect(api).toHaveBeenCalledTimes(1);
});
