import { webcrypto, createHash } from 'node:crypto';
import { act } from '@testing-library/react';
import { ApiError } from '../../auth/api';
import { sendBinary, studioItem } from '../api';
import { fileChecksum, readDuration, transfer } from '../upload';
import { item } from '../../../test-support/studioFixtures';

jest.mock('../api', () => ({ sendBinary: jest.fn(), studioItem: jest.fn() }));
const send = jest.mocked(sendBinary);
const refresh = jest.mocked(studioItem);
const file = new File(['abcd'], 'clip.mp4');
beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

it('hashes actual file bytes using SHA-256', async () => {
  Object.defineProperty(globalThis.crypto, 'subtle', { value: webcrypto.subtle, configurable: true });
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new Uint8Array([97, 98, 99, 100]).buffer,
    configurable: true,
  });
  expect(await fileChecksum(file)).toBe(createHash('sha256').update('abcd').digest('hex'));
});

it.each(['metadata', 'unknown', 'error', 'timeout'])(
  'releases the preview URL after %s duration detection',
  async (mode) => {
    URL.createObjectURL = jest.fn(() => 'blob:preview');
    URL.revokeObjectURL = jest.fn();
    const original = document.createElement.bind(document);
    const video = original('video');
    jest
      .spyOn(document, 'createElement')
      .mockImplementation((...args) => (args[0] === 'video' ? video : original(...args)));
    Object.defineProperty(video, 'duration', { value: mode === 'metadata' ? 12 : Infinity, configurable: true });
    const duration = readDuration(file);
    if (mode === 'timeout') jest.advanceTimersByTime(4000);
    else video.dispatchEvent(new Event(mode === 'error' ? 'error' : 'loadedmetadata'));
    await expect(duration).resolves.toBe(mode === 'metadata' ? 12 : undefined);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(video.onloadedmetadata).toBeNull();
    expect(video.onerror).toBeNull();
    jest.restoreAllMocks();
  }
);

it('uploads only the remaining chunks and reports server acknowledged offsets', async () => {
  send.mockResolvedValueOnce(item({ receivedBytes: 2 })).mockResolvedValueOnce(item({ receivedBytes: 4 }));
  const update = jest.fn();
  const signal = new AbortController().signal;
  await transfer(file, item(), 2, signal, update);
  expect(send.mock.calls.map(([path, body]) => [path, body.size])).toEqual([
    ['/videos/upload-1/chunk?offset=0', 2],
    ['/videos/upload-1/chunk?offset=2', 2],
  ]);
  expect(update).toHaveBeenLastCalledWith(item({ receivedBytes: 4 }));
});
it('reconciles an ambiguous network failure with the confirmed server offset', async () => {
  send.mockRejectedValueOnce(new ApiError('offline', 0)).mockResolvedValueOnce(item({ receivedBytes: 4 }));
  refresh.mockResolvedValue(item({ receivedBytes: 2 }));
  const promise = transfer(file, item(), 2, new AbortController().signal, jest.fn());
  await jest.runAllTimersAsync();
  await promise;
  expect(send.mock.calls[1][0]).toContain('offset=2');
});
it.each([new Error('bad data'), new ApiError('unauthorized', 401)])(
  'does not retry unrecoverable failures',
  async (error) => {
    send.mockRejectedValueOnce(error);
    await expect(transfer(file, item(), 2, new AbortController().signal, jest.fn())).rejects.toBe(error);
    expect(refresh).not.toHaveBeenCalled();
  }
);
it('stops after the retry budget when the connection remains unavailable', async () => {
  send.mockRejectedValue(new ApiError('offline', 0));
  refresh.mockRejectedValue(new ApiError('offline', 0));
  const promise = transfer(file, item(), 2, new AbortController().signal, jest.fn());
  const outcome = expect(promise).rejects.toMatchObject({ status: 0 });
  await jest.runAllTimersAsync();
  await outcome;
  expect(send).toHaveBeenCalledTimes(3);
});
it('propagates a permission failure while reconciling progress', async () => {
  send.mockRejectedValueOnce(new ApiError('conflict', 409));
  refresh.mockRejectedValueOnce(new ApiError('forbidden', 403));
  const promise = transfer(file, item(), 2, new AbortController().signal, jest.fn());
  const outcome = expect(promise).rejects.toMatchObject({ status: 403 });
  await jest.runAllTimersAsync();
  await outcome;
});
it('supports abortion before sending and during the retry delay', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(transfer(file, item(), 2, controller.signal, jest.fn())).rejects.toBeDefined();
  expect(send).not.toHaveBeenCalled();
  const retry = new AbortController();
  send.mockRejectedValueOnce(new ApiError('offline', 0));
  const promise = transfer(file, item(), 2, retry.signal, jest.fn());
  const outcome = expect(promise).rejects.toBeDefined();
  await act(async () => {});
  retry.abort();
  await jest.runAllTimersAsync();
  await outcome;
  expect(refresh).not.toHaveBeenCalled();
});
it('does not resend an already completed file', async () => {
  await transfer(file, item({ receivedBytes: 4 }), 2, new AbortController().signal, jest.fn());
  expect(send).not.toHaveBeenCalled();
});
