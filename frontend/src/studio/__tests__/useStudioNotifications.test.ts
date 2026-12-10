import { act, renderHook } from '@testing-library/react';
import { useStudioNotifications } from '../useStudioNotifications';
import { studioList } from '../api';
import { item, deferred } from '../../../test-support/studioFixtures';
jest.mock('../api', () => ({ ...jest.requireActual('../api'), studioList: jest.fn() }));
const list = jest.mocked(studioList);
beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());
it('does not request private data for guests', () => {
  const notify = jest.fn();
  const { result } = renderHook(() => useStudioNotifications(undefined, notify));
  act(() => result.current());
  expect(list).not.toHaveBeenCalled();
  expect(notify).toHaveBeenCalledWith('No tienes avisos de procesamiento.');
});
it('notifies once for newly finished items and exposes the latest completed jobs', async () => {
  const notify = jest.fn();
  list.mockResolvedValue([
    item({ id: 'pending' }),
    item({ id: 'old', status: 'READY', finishedAt: new Date(Date.now() - 60000).toISOString() }),
    item({ id: 'recent', status: 'READY', finishedAt: new Date().toISOString() }),
  ]);
  const { result, unmount } = renderHook(() => useStudioNotifications(1, notify));
  await act(async () => {});
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('Ya disponible'));
  await act(async () => jest.advanceTimersByTime(5000));
  expect(notify).toHaveBeenCalledTimes(1);
  act(() => result.current());
  expect(notify).toHaveBeenLastCalledWith(expect.stringContaining('Listo'));
  unmount();
  await act(async () => jest.advanceTimersByTime(10000));
  expect(list).toHaveBeenCalledTimes(2);
});
it('reports processing failures and keeps previous account details private', async () => {
  const notify = jest.fn();
  list.mockResolvedValue([item({ status: 'ERROR', finishedAt: new Date().toISOString(), failure: 'Broken file' })]);
  const view = renderHook(({ id }) => useStudioNotifications(id, notify), { initialProps: { id: 1 } });
  await act(async () => {});
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('Broken file'));
  list.mockReturnValue(new Promise(() => {}));
  view.rerender({ id: 2 });
  act(() => view.result.current());
  expect(notify).toHaveBeenLastCalledWith('No tienes avisos de procesamiento.');
});
it('retries transient errors and ignores responses after unmount', async () => {
  const notify = jest.fn();
  list.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
  const view = renderHook(() => useStudioNotifications(1, notify));
  await act(async () => {});
  await act(async () => jest.advanceTimersByTime(5000));
  act(() => view.result.current());
  expect(notify).toHaveBeenLastCalledWith('No tienes avisos de procesamiento.');
  const pending = deferred<ReturnType<typeof item>[]>();
  list.mockReturnValueOnce(pending.promise);
  await act(async () => jest.advanceTimersByTime(5000));
  view.unmount();
  await act(async () => pending.resolve([item({ status: 'READY', finishedAt: new Date().toISOString() })]));
  expect(notify).toHaveBeenCalledTimes(1);
});
