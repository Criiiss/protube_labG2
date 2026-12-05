import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CommentsSection } from '../CommentsSection';
import { useComments } from '../useComments';
import type { Comment } from '../commentsApi';

jest.mock('../useComments');
const mockedHook = jest.mocked(useComments);
const user = { id: 2, username: 'owner', displayName: 'Owner', avatarUrl: null };
const comment: Comment = {
  id: 1,
  videoId: 'v',
  authorId: 2,
  username: 'owner',
  displayName: 'Owner Name',
  avatarUrl: null,
  content: 'original',
  parentId: null,
  likeCount: 0,
  likedByCurrentUser: false,
  createdAt: '2026-01-01T10:00:00Z',
};
const state = () => ({
  comments: [comment],
  loading: false,
  submitting: false,
  error: '',
  submitError: '',
  addComment: jest.fn().mockResolvedValue(comment),
  editComment: jest.fn().mockResolvedValue(comment),
  removeComment: jest.fn().mockResolvedValue(undefined),
  toggleLike: jest.fn().mockResolvedValue(comment),
  reload: jest.fn().mockResolvedValue(undefined),
});
let model: ReturnType<typeof state>;
beforeEach(() => {
  model = state();
  mockedHook.mockImplementation(() => model);
  window.location.hash = '';
});

it('renders roots and nested replies newest first and counts all comments', () => {
  model.comments = [
    comment,
    { ...comment, id: 2, content: 'new root', createdAt: '2026-02-01' },
    { ...comment, id: 3, parentId: '1', content: 'old reply' },
    { ...comment, id: 4, parentId: 1, content: 'new reply', createdAt: '2026-02-01' },
  ];
  const { container } = render(<CommentsSection videoId="v" user={null} />);
  expect(Array.from(container.querySelectorAll('.comment-body > p')).map((node) => node.textContent)).toEqual([
    'new root',
    'original',
    'new reply',
    'old reply',
  ]);
  expect(container.querySelector('.comments-heading span')).toHaveTextContent('4');
  expect(screen.queryByText('Editar')).not.toBeInTheDocument();
});

it.each([
  [null, 'first_last', 'FL'],
  ['  ', 'first', 'F'],
  [null, '', '?'],
  ['Mary Ann Smith', 'user', 'MA'],
] as const)('uses initials when the avatar is absent (%s, %s)', (displayName, username, initials) => {
  model.comments = [{ ...comment, displayName, username, createdAt: 'invalid' }];
  const { container } = render(<CommentsSection videoId="v" user={user} />);
  expect(container.querySelector('.comment-avatar-fallback')).toHaveTextContent(initials);
  expect(screen.getByText('Fecha no disponible')).toBeInTheDocument();
});

it.each(['http://example.test/a.png', 'https://example.test/a.png', 'data:image/png;base64,abc', '/media/avatar.png'])(
  'renders avatar %s and hides broken images',
  (avatarUrl) => {
    model.comments = [{ ...comment, avatarUrl }];
    render(<CommentsSection videoId="v" user={user} />);
    const image = screen.getByRole('img', { name: 'Foto de perfil de Owner Name' });
    expect(image).toHaveAttribute('src', avatarUrl);
    fireEvent.error(image);
    expect(image).toHaveStyle({ display: 'none' });
  }
);

it('shows loading, errors, submission errors and empty states', () => {
  model.comments = [];
  model.loading = true;
  const view = render(<CommentsSection videoId="v" user={user} />);
  expect(screen.getByRole('status')).toHaveTextContent('Cargando');
  expect(screen.queryByText(/Todavía/)).not.toBeInTheDocument();
  model.loading = false;
  model.error = 'Load failed';
  model.submitError = 'Publish failed';
  view.rerender(<CommentsSection videoId="v" user={user} />);
  expect(screen.getAllByRole('alert').map((node) => node.textContent)).toEqual(['Publish failed', 'Load failed']);
  expect(screen.queryByText(/Todavía/)).not.toBeInTheDocument();
  model.error = '';
  model.submitError = '';
  view.rerender(<CommentsSection videoId="v" user={user} />);
  expect(screen.getByText(/Todavía no hay comentarios/)).toBeInTheDocument();
});

it('ignores empty submissions and publishes trimmed content', async () => {
  render(<CommentsSection videoId="v" user={user} />);
  const input = screen.getByRole('textbox', { name: 'Escribe un comentario' });
  fireEvent.submit(input.closest('form')!);
  expect(model.addComment).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: ' hello ' } });
  expect(screen.getByText('7/2000')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
  await waitFor(() => expect(input).toHaveValue(''));
  expect(model.addComment).toHaveBeenCalledWith('hello');
});

it('retains the draft when publication fails', async () => {
  model.addComment.mockRejectedValue(new Error('offline'));
  render(<CommentsSection videoId="v" user={user} />);
  const input = screen.getByRole('textbox', { name: 'Escribe un comentario' });
  fireEvent.change(input, { target: { value: 'draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
  await waitFor(() => expect(model.addComment).toHaveBeenCalled());
  expect(input).toHaveValue('draft');
});

it('redirects guests to login for publication, replies and likes', () => {
  render(<CommentsSection videoId="v" user={null} />);
  const input = screen.getByRole('textbox', { name: 'Escribe un comentario' });
  fireEvent.change(input, { target: { value: 'hello' } });
  fireEvent.click(screen.getByRole('button', { name: 'Comentar' }));
  const redirect = '#/login?redirect=%2Fwatch%3Fvideo%3Dv';
  expect(window.location.hash).toBe(redirect);
  window.location.hash = '';
  fireEvent.click(screen.getByRole('button', { name: 'Dar me gusta' }));
  expect(window.location.hash).toBe(redirect);
  window.location.hash = '';
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
  const reply = screen.getByRole('textbox', { name: 'Responder a Owner Name' });
  fireEvent.change(reply, { target: { value: 'reply' } });
  fireEvent.submit(reply.closest('form')!);
  expect(window.location.hash).toBe(redirect);
  expect(model.addComment).not.toHaveBeenCalled();
  expect(model.toggleLike).not.toHaveBeenCalled();
});

it('opens and cancels replies, ignores blanks and publishes a trimmed reply', async () => {
  render(<CommentsSection videoId="v" user={user} />);
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByRole('textbox', { name: /Responder a/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
  const input = screen.getByRole('textbox', { name: 'Responder a Owner Name' });
  fireEvent.submit(input.closest('form')!);
  expect(model.addComment).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: ' reply ' } });
  fireEvent.click(within(input.closest('form')!).getByRole('button', { name: 'Responder' }));
  await waitFor(() => expect(input).not.toBeInTheDocument());
  expect(model.addComment).toHaveBeenCalledWith('reply', 1);
});

it('allows owners to edit, cancel, reject blanks and save trimmed changes', async () => {
  render(<CommentsSection videoId="v" user={user} />);
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
  expect(screen.queryByRole('textbox', { name: /Responder a/ })).not.toBeInTheDocument();
  let input = screen.getByRole('textbox', { name: 'Editar comentario' });
  fireEvent.change(input, { target: { value: 'discard' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
  input = screen.getByRole('textbox', { name: 'Editar comentario' });
  expect(input).toHaveValue('original');
  fireEvent.change(input, { target: { value: ' ' } });
  fireEvent.submit(input.closest('form')!);
  expect(model.editComment).not.toHaveBeenCalled();
  model.editComment.mockRejectedValueOnce(new Error('forbidden'));
  fireEvent.change(input, { target: { value: ' updated ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(model.editComment).toHaveBeenCalledTimes(1));
  expect(input).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(input).not.toBeInTheDocument());
  expect(model.editComment).toHaveBeenLastCalledWith(1, 'updated');
});

it('only deletes after confirmation and dispatches likes and unlikes', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  const view = render(<CommentsSection videoId="v" user={user} />);
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
  expect(model.removeComment).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));
  await waitFor(() => expect(model.removeComment).toHaveBeenCalledWith(1));
  fireEvent.click(screen.getByRole('button', { name: 'Dar me gusta' }));
  await waitFor(() => expect(model.toggleLike).toHaveBeenCalledWith(1, false));
  model.comments = [{ ...comment, likedByCurrentUser: true, likeCount: 1 }];
  model.toggleLike.mockRejectedValue(new Error('offline'));
  view.rerender(<CommentsSection videoId="v" user={user} />);
  expect(screen.getByRole('button', { name: 'Quitar me gusta' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Quitar me gusta' }));
  await waitFor(() => expect(model.toggleLike).toHaveBeenCalledWith(1, true));
  confirm.mockRestore();
});

it('disables publication, replies and editing while submitting', () => {
  const view = render(<CommentsSection videoId="v" user={user} />);
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }));
  model.submitting = true;
  view.rerender(<CommentsSection videoId="v" user={user} />);
  expect(screen.getAllByRole('button', { name: 'Publicando...' })).toHaveLength(2);
  expect(screen.getByRole('textbox', { name: 'Responder a Owner Name' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
  expect(screen.getByRole('textbox', { name: 'Editar comentario' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Guardando...' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
});

it('hides owner controls for another authenticated user', () => {
  render(<CommentsSection videoId="v" user={{ ...user, id: 99 }} />);
  expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
});
