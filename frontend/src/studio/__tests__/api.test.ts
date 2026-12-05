import { api, ApiError } from '../../auth/api';
import * as studio from '../api';
import { metadata, item } from '../../../test-support/studioFixtures';

jest.mock('../../auth/api', () => ({ ...jest.requireActual('../../auth/api'), api: jest.fn() }));
beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.resetMocks();
});

it('uses authenticated API contracts for upload creation, editing and lifecycle operations', async () => {
  await studio.studioDelete('u');
  expect(api).toHaveBeenLastCalledWith('/studio/videos/u/permanent', undefined, 'DELETE');
  jest.mocked(api).mockResolvedValue(item());
  await studio.studioList();
  expect(api).toHaveBeenLastCalledWith('/studio/videos');
  await studio.studioLimits();
  expect(api).toHaveBeenLastCalledWith('/studio/limits');
  await studio.studioItem('u');
  expect(api).toHaveBeenLastCalledWith('/studio/videos/u');
  await studio.studioStart('clip.mp4', 4, 'sha', metadata);
  expect(api).toHaveBeenLastCalledWith('/studio/videos', { filename: 'clip.mp4', bytes: 4, checksum: 'sha', metadata });
  await studio.studioEdit('u', metadata);
  expect(api).toHaveBeenLastCalledWith('/studio/videos/u', metadata, 'PATCH');
  await studio.studioFinish('u');
  expect(api).toHaveBeenLastCalledWith('/studio/videos/u/finish', {});
  await studio.studioCancel('u');
  expect(api).toHaveBeenLastCalledWith('/studio/videos/u', undefined, 'DELETE');
  await studio.studioPlayback('u');
  expect(api).toHaveBeenLastCalledWith('/studio/play/u');
});
it('sends binary bytes with cookie credentials, CSRF header and cancellation signal', async () => {
  const body = new Blob(['data']);
  const controller = new AbortController();
  fetchMock.mockResponseOnce(JSON.stringify(item()));
  await expect(studio.sendBinary('/videos/u/chunk?offset=0', body, controller.signal)).resolves.toEqual(item());
  expect(fetchMock).toHaveBeenCalledWith('other/studio/videos/u/chunk?offset=0', {
    method: 'PUT',
    body,
    signal: controller.signal,
    credentials: 'include',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Protube-Request': '1' },
  });
});
it('distinguishes network errors, user cancellation and malformed server errors', async () => {
  fetchMock.mockRejectOnce(new Error('offline'));
  await expect(studio.sendBinary('/upload', new Blob())).rejects.toMatchObject({ status: 0 });
  const controller = new AbortController();
  controller.abort();
  const abort = new DOMException('Aborted', 'AbortError');
  fetchMock.mockRejectOnce(abort);
  await expect(studio.sendBinary('/upload', new Blob(), controller.signal)).rejects.toBe(abort);
  fetchMock.mockResponseOnce(JSON.stringify({ message: 'Conflict' }), { status: 409 });
  await expect(studio.sendBinary('/upload', new Blob())).rejects.toEqual(new ApiError('Conflict', 409));
  fetchMock.mockResponseOnce('not json', { status: 500 });
  await expect(studio.sendBinary('/upload', new Blob())).rejects.toMatchObject({
    status: 500,
    message: 'No se pudo enviar el archivo.',
  });
});
