import { act, renderHook } from '@testing-library/react';
import { useComments } from '../useComments';

jest.mock('../../utils/Env', () => ({ getEnv: () => ({ PROFILE_DEMO: true }) }));

it('supports demo publication, editing, replies, likes and deletion without a server', async () => {
  const hook = renderHook(() => useComments('demo-1'));
  expect(hook.result.current.loading).toBe(false);
  expect(hook.result.current.comments).toHaveLength(1);
  const clock = jest.spyOn(Date, 'now').mockReturnValueOnce(2).mockReturnValueOnce(3);
  await act(async () => {
    await hook.result.current.addComment('root');
  });
  await act(async () => {
    await hook.result.current.addComment('reply', 2);
  });
  await act(async () => {
    await hook.result.current.editComment('2', ' edited ');
  });
  expect(hook.result.current.comments[1].content).toBe('edited');
  await act(async () => {
    await hook.result.current.toggleLike(2, false);
  });
  expect(hook.result.current.comments[1].likeCount).toBe(1);
  await act(async () => {
    await hook.result.current.toggleLike(2, true);
  });
  await act(async () => {
    await hook.result.current.toggleLike(2, true);
  });
  expect(hook.result.current.comments[1].likeCount).toBe(0);
  await act(async () => {
    await expect(hook.result.current.toggleLike(99, false)).rejects.toThrow('no existe');
  });
  await act(async () => {
    await hook.result.current.removeComment('2');
  });
  expect(hook.result.current.comments.map((item) => item.id)).toEqual([1]);
  await act(async () => {
    await hook.result.current.reload();
  });
  expect(hook.result.current.error).toBe('');
  clock.mockRestore();
});

it('filters demo comments when changing videos', () => {
  const hook = renderHook(({ video }) => useComments(video), { initialProps: { video: 'other' } });
  expect(hook.result.current.comments).toEqual([]);
  hook.rerender({ video: 'demo-1' });
  expect(hook.result.current.comments).toHaveLength(1);
});
