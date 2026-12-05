import { act, renderHook, waitFor } from '@testing-library/react';
import { ApiError } from '../../auth/api';
import * as api from '../commentsApi';
import { useComments } from '../useComments';

jest.mock('../commentsApi');
const requests = jest.mocked(api);
const root: api.Comment = {
  id: 1,
  videoId: 'v',
  authorId: 2,
  username: 'author',
  displayName: null,
  avatarUrl: null,
  content: 'original',
  parentId: null,
  likeCount: 0,
  likedByCurrentUser: false,
  createdAt: '2026-01-01T10:00:00Z',
};

beforeEach(() => {
  jest.resetAllMocks();
  requests.getVideoComments.mockResolvedValue([root, { ...root, id: 2, parentId: '1' }, { ...root, id: 3 }]);
});

async function loaded() {
  const hook = renderHook(() => useComments('v'));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

it('loads, reloads and replaces comments when the video changes', async () => {
  const hook = renderHook(({ video }) => useComments(video), { initialProps: { video: 'v' } });
  expect(hook.result.current.loading).toBe(true);
  await waitFor(() => expect(hook.result.current.comments).toHaveLength(3));
  requests.getVideoComments.mockResolvedValue([]);
  await act(async () => {
    await hook.result.current.reload();
  });
  expect(hook.result.current.comments).toEqual([]);
  hook.rerender({ video: 'new' });
  await waitFor(() => expect(requests.getVideoComments).toHaveBeenLastCalledWith('new'));
});

it.each([new ApiError('Access denied', 403), new Error('offline')])(
  'reports load failures and recovers on reload: %s',
  async (error) => {
    requests.getVideoComments.mockRejectedValueOnce(error);
    const hook = await loaded();
    expect(hook.result.current.error).toBe(
      error instanceof ApiError ? error.message : 'No se pudieron cargar los comentarios.'
    );
    await act(async () => {
      await hook.result.current.reload();
    });
    expect(hook.result.current.error).toBe('');
    expect(hook.result.current.comments).toHaveLength(3);
  }
);

it('publishes roots and replies and keeps submission state until the server responds', async () => {
  const hook = await loaded();
  let resolve!: (value: api.Comment) => void;
  requests.createComment.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  let pending!: Promise<api.Comment>;
  act(() => {
    pending = hook.result.current.addComment('new');
  });
  expect(hook.result.current.submitting).toBe(true);
  await act(async () => {
    resolve({ ...root, id: 4 });
    await pending;
  });
  expect(hook.result.current.submitting).toBe(false);
  requests.createComment.mockResolvedValue({ ...root, id: 5, parentId: 1 });
  await act(async () => {
    await hook.result.current.addComment('reply', 1);
  });
  expect(requests.createComment).toHaveBeenNthCalledWith(1, 'v', 'new', null);
  expect(requests.createComment).toHaveBeenLastCalledWith('v', 'reply', 1);
  expect(hook.result.current.comments).toHaveLength(5);
});

it.each([new ApiError('Rejected', 400), new Error('offline')])(
  'preserves comments after failed publication: %s',
  async (error) => {
    const hook = await loaded();
    requests.createComment.mockRejectedValue(error);
    await act(async () => {
      await expect(hook.result.current.addComment('new')).rejects.toBe(error);
    });
    expect(hook.result.current.comments).toHaveLength(3);
    expect(hook.result.current.submitting).toBe(false);
    expect(hook.result.current.submitError).toBe(
      error instanceof ApiError ? error.message : 'No se pudo publicar el comentario.'
    );
  }
);

it('validates edits before sending them and replaces only the edited comment', async () => {
  const hook = await loaded();
  for (const [id, text, message] of [
    [1, ' ', 'vacío'],
    [1, 'x'.repeat(2001), '2000'],
    [99, 'ok', 'existe'],
  ] as const) {
    await act(async () => {
      await expect(hook.result.current.editComment(id, text)).rejects.toThrow(message);
    });
  }
  expect(requests.updateVideoComment).not.toHaveBeenCalled();
  requests.updateVideoComment.mockResolvedValue({ ...root, content: 'updated' });
  await act(async () => {
    await hook.result.current.editComment('1', ' updated ');
  });
  expect(requests.updateVideoComment).toHaveBeenCalledWith('v', '1', 'updated');
  expect(hook.result.current.comments.map((item) => item.content)).toEqual(['updated', 'original', 'original']);
});

it.each([new ApiError('Forbidden', 403), new Error('offline')])('reports edit failures: %s', async (error) => {
  const hook = await loaded();
  requests.updateVideoComment.mockRejectedValue(error);
  const message = error instanceof ApiError ? error.message : 'No se pudo editar el comentario.';
  await act(async () => {
    await expect(hook.result.current.editComment(1, 'new')).rejects.toThrow(message);
  });
  expect(hook.result.current.submitError).toBe(message);
  expect(hook.result.current.comments[0]).toEqual(root);
});

it('removes a comment and its replies while retaining unrelated comments', async () => {
  const hook = await loaded();
  await act(async () => {
    await hook.result.current.removeComment('1');
  });
  expect(requests.deleteVideoComment).toHaveBeenCalledWith('v', '1');
  expect(hook.result.current.comments.map((item) => item.id)).toEqual([3]);
});

it('likes and unlikes only the requested comment', async () => {
  const hook = await loaded();
  requests.likeVideoComment.mockResolvedValue({ ...root, likeCount: 1, likedByCurrentUser: true });
  requests.unlikeVideoComment.mockResolvedValue(root);
  await act(async () => {
    await hook.result.current.toggleLike('1', false);
  });
  expect(hook.result.current.comments[0].likeCount).toBe(1);
  expect(hook.result.current.comments[1].likeCount).toBe(0);
  await act(async () => {
    await hook.result.current.toggleLike(1, true);
  });
  expect(requests.unlikeVideoComment).toHaveBeenCalledWith('v', 1);
  expect(hook.result.current.comments[0]).toEqual(root);
});

it('does not remove or change comments when deletion or likes fail', async () => {
  const hook = await loaded();
  requests.deleteVideoComment.mockRejectedValue(new Error('offline'));
  requests.likeVideoComment.mockRejectedValue(new Error('offline'));
  await act(async () => {
    await expect(hook.result.current.removeComment(1)).rejects.toThrow('offline');
    await expect(hook.result.current.toggleLike(1, false)).rejects.toThrow('offline');
  });
  expect(hook.result.current.comments).toHaveLength(3);
  expect(hook.result.current.comments[0]).toEqual(root);
});
