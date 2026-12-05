import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ApiError } from '../../auth/api';
import { StudioPage } from '../StudioPage';
import * as api from '../api';
import * as upload from '../upload';
import type { Item } from '../api';
import { item, metadata, deferred } from '../../../test-support/studioFixtures';

jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  studioList: jest.fn(),
  studioLimits: jest.fn(),
  studioItem: jest.fn(),
  studioStart: jest.fn(),
  studioEdit: jest.fn(),
  studioFinish: jest.fn(),
  studioCancel: jest.fn(),
  studioDelete: jest.fn(),
  sendBinary: jest.fn(),
}));
jest.mock('../upload', () => ({ fileChecksum: jest.fn(), readDuration: jest.fn(), transfer: jest.fn() }));
const store = new Map<string, Item>();
const limits = { maxBytes: 16, maxSeconds: 30, chunkBytes: 2, imageBytes: 8 };
const video = () => new File(['abcd'], 'clip.mp4', { type: 'video/mp4' });
const getFileInput = () => document.querySelector<HTMLInputElement>('input[accept=".mp4,.mov,.webm"]')!;
const thumbnailInput = () => screen.getByLabelText(/Miniatura personalizada/);
const submit = () => fireEvent.submit(document.querySelector('form')!);
const change = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers();
  store.clear();
  window.location.hash = '/studio';
  jest.mocked(api.studioList).mockImplementation(async () => [...store.values()]);
  jest.mocked(api.studioLimits).mockResolvedValue(limits);
  jest.mocked(api.studioItem).mockImplementation(async (id) => store.get(id)!);
  jest.mocked(api.studioStart).mockImplementation(async (filename, totalBytes, checksum, data) => {
    const created = item({ filename, totalBytes, checksum, metadata: data });
    store.set(created.id, created);
    return created;
  });
  jest.mocked(api.studioEdit).mockImplementation(async (id, data) => {
    const updated = { ...store.get(id)!, metadata: data };
    store.set(id, updated);
    return updated;
  });
  jest.mocked(api.studioFinish).mockImplementation(async (id) => {
    const updated = { ...store.get(id)!, status: 'QUEUED' as const };
    store.set(id, updated);
    return updated;
  });
  jest.mocked(api.studioCancel).mockImplementation(async (id) => {
    store.delete(id);
  });
  jest.mocked(api.studioDelete).mockImplementation(async (id) => {
    store.delete(id);
  });
  jest.mocked(api.sendBinary).mockResolvedValue(item());
  jest.mocked(upload.fileChecksum).mockResolvedValue('hash');
  jest.mocked(upload.readDuration).mockResolvedValue(10);
  jest.mocked(upload.transfer).mockImplementation(async (file, initial, _chunk, signal, update) => {
    signal.throwIfAborted();
    const updated = { ...initial, receivedBytes: file.size };
    store.set(initial.id, updated);
    update(updated);
  });
});
afterEach(() => jest.useRealTimers());
async function open(items: Item[] = []) {
  items.forEach((value) => store.set(value.id, value));
  const view = render(<StudioPage />);
  await act(async () => {});
  return view;
}
async function choose(file?: File) {
  await act(async () => fireEvent.change(getFileInput(), { target: { files: file ? [file] : [] } }));
}
async function save() {
  await act(async () => submit());
}
async function select(title = metadata.title) {
  await act(async () =>
    fireEvent.click(within(document.querySelector('.studio-list')!).getByRole('button', { name: title }))
  );
}

it('confirms deletion of an uploaded video, removes it and clears its editor', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  await open([item({ status: 'READY' })]);
  await select();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: `Eliminar vídeo ${metadata.title}` })));
  expect(api.studioDelete).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: `Eliminar vídeo ${metadata.title}` })));
  expect(api.studioDelete).toHaveBeenCalledWith('upload-1');
  expect(screen.getByRole('status')).toHaveTextContent('Vídeo eliminado definitivamente');
  expect(screen.getByLabelText('Título')).toHaveValue('');
  expect(screen.queryByRole('button', { name: `Eliminar vídeo ${metadata.title}` })).not.toBeInTheDocument();
  confirm.mockRestore();
});

it('keeps processing videos protected and shows failed deletion without losing the item', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  await open([
    item({ status: 'PROCESSING' }),
    item({ id: 'ready', status: 'READY', metadata: { ...metadata, title: 'Ready item' } }),
  ]);
  expect(screen.getByRole('button', { name: `Eliminar vídeo ${metadata.title}` })).toBeDisabled();
  jest.mocked(api.studioDelete).mockRejectedValueOnce(new Error('Delete failed'));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Eliminar vídeo Ready item' })));
  expect(screen.getByRole('alert')).toHaveTextContent('Delete failed');
  expect(screen.getByRole('button', { name: 'Eliminar vídeo Ready item' })).toBeInTheDocument();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Eliminar vídeo Ready item' })));
  expect(screen.queryByRole('button', { name: 'Eliminar vídeo Ready item' })).not.toBeInTheDocument();
  confirm.mockRestore();
});

it('names link-only videos Privado and owner-only videos Archivado without changing access semantics', async () => {
  await open([item({ status: 'READY' })]);
  await select();
  expect(screen.queryByRole('option', { name: 'No listado' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Visibilidad'), { target: { value: 'UNLISTED' } });
  expect(screen.getByRole('option', { name: 'Privado' })).toHaveValue('UNLISTED');
  expect(screen.getByText(/Solo quienes tengan el enlace/)).toBeInTheDocument();
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ visibility: 'UNLISTED', draft: false })
  );
  fireEvent.change(screen.getByLabelText('Visibilidad'), { target: { value: 'PRIVATE' } });
  expect(screen.getByRole('option', { name: 'Archivado' })).toHaveValue('PRIVATE');
  expect(screen.getByText(/Solo tú puedes ver/)).toBeInTheDocument();
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ visibility: 'PRIVATE', draft: false })
  );
});

it('opens the owner video selected from the profile and preserves editing between polls', async () => {
  const draft = item({ status: 'READY', metadata: { ...metadata, draft: true } });
  store.set(draft.id, draft);
  render(<StudioPage editId={draft.id} />);
  await act(async () => {});
  expect(screen.getByLabelText('Visibilidad')).toHaveValue('DRAFT');
  expect(screen.getByLabelText('Título')).toHaveValue(metadata.title);
  expect(screen.getByRole('link', { name: 'Volver a mi perfil' })).toHaveAttribute('href', '#/profile');
  change('Título', 'Updated draft');
  await act(async () => jest.advanceTimersByTime(2500));
  expect(screen.getByLabelText('Título')).toHaveValue('Updated draft');
  change('Visibilidad', 'PUBLIC');
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    draft.id,
    expect.objectContaining({ title: 'Updated draft', draft: false, visibility: 'PUBLIC' })
  );
  expect(api.studioStart).not.toHaveBeenCalled();
});

it('reports missing or inaccessible profile editor links without selecting another video', async () => {
  render(<StudioPage editId="not-owned" />);
  await act(async () => {});
  expect(screen.getByRole('alert')).toHaveTextContent('No se encontró el vídeo o no tienes permiso');
  expect(screen.getByLabelText('Título')).toHaveValue('');
});

it('validates filename, empty files, size and duration before allocating an upload', async () => {
  await open();
  await choose();
  await choose(new File(['x'], 'bad.avi'));
  expect(screen.getByRole('alert')).toHaveTextContent('MP4, MOV o WebM');
  await choose(new File([], 'empty.mp4'));
  expect(screen.getByRole('alert')).toHaveTextContent('vacío');
  await choose(new File(['x'.repeat(17)], 'big.mov'));
  expect(screen.getByRole('alert')).toHaveTextContent('tamaño');
  jest.mocked(upload.readDuration).mockResolvedValueOnce(31);
  await choose(video());
  expect(screen.getByRole('alert')).toHaveTextContent('duración');
  expect(api.studioStart).not.toHaveBeenCalled();
});
it('accepts drag and drop and does not replace a title entered by the owner', async () => {
  await open();
  change('Título', 'My chosen title');
  const drop = document.querySelector('.studio-drop')!;
  fireEvent.dragOver(drop);
  expect(drop).toHaveClass('dragging');
  fireEvent.dragLeave(drop);
  expect(drop).not.toHaveClass('dragging');
  jest.mocked(upload.readDuration).mockResolvedValueOnce(undefined);
  await act(async () => fireEvent.drop(drop, { dataTransfer: { files: [video()] } }));
  expect(screen.getByLabelText('Título')).toHaveValue('My chosen title');
  expect(screen.getByRole('button', { name: 'Subir vídeo' })).toBeEnabled();
});
it('ignores a stale metadata result when another file is chosen', async () => {
  await open();
  const pending = deferred<number>();
  jest.mocked(upload.readDuration).mockReturnValueOnce(pending.promise);
  fireEvent.change(getFileInput(), { target: { files: [new File(['a'], 'first.mp4')] } });
  await choose(new File(['b'], 'second.mov'));
  await act(async () => pending.resolve(10));
  expect(screen.getByLabelText('Título')).toHaveValue('second');
});
it('requires a title and an actual file before starting an upload', async () => {
  await open();
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent('Introduce un título.');
  change('Título', 'Title');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent('Selecciona un archivo');
  expect(api.studioStart).not.toHaveBeenCalled();
});
it('uploads all metadata, a custom thumbnail and bytes before requesting processing', async () => {
  await open();
  await choose(video());
  expect(screen.getByLabelText('Título')).toHaveValue('clip');
  change('Descripción', 'Description changed');
  change(/Etiquetas/, ' one, two, , ');
  change('Categoría', 'gaming');
  change('Idioma', 'en');
  fireEvent.click(screen.getByLabelText('Solo mayores de 18 años'));
  fireEvent.click(screen.getByLabelText('Permitir comentarios'));
  fireEvent.change(thumbnailInput(), { target: { files: [new File(['png'], 'thumbnail.png')] } });
  await save();
  expect(api.studioStart).toHaveBeenCalledWith('clip.mp4', 4, 'hash', expect.objectContaining({ title: 'clip' }));
  expect(api.sendBinary).toHaveBeenCalledWith('/videos/upload-1/thumbnail', expect.any(File), expect.any(AbortSignal));
  expect(api.studioEdit).toHaveBeenCalledWith(
    'upload-1',
    expect.objectContaining({
      description: 'Description changed',
      tags: ['one', 'two'],
      category: 'gaming',
      language: 'en',
      ageRestricted: true,
      commentsAllowed: false,
      thumbnail: 'custom',
    })
  );
  expect(upload.transfer).toHaveBeenCalled();
  expect(api.studioFinish).toHaveBeenCalledWith('upload-1');
  expect(screen.getByRole('status')).toHaveTextContent('Subida completa');
});
it('programs a public upload and allows clearing the schedule by changing visibility', async () => {
  await open();
  await choose(video());
  change('Visibilidad', 'SCHEDULED');
  change(/Programar publicación/, '2030-01-02T12:00');
  expect(screen.getByRole('button', { name: 'Subir y programar' })).toBeInTheDocument();
  change('Visibilidad', 'UNLISTED');
  expect(screen.queryByLabelText(/Programar publicación/)).not.toBeInTheDocument();
  change('Visibilidad', 'SCHEDULED');
  change(/Programar publicación/, '2030-01-02T12:00');
  await save();
  expect(api.studioEdit).toHaveBeenCalledWith(
    'upload-1',
    expect.objectContaining({
      visibility: 'PUBLIC',
      publishAt: new Date('2030-01-02T12:00').toISOString(),
    })
  );
});
it('resumes only the original file and uses the server progress rather than resending it', async () => {
  await open([item({ receivedBytes: 2 })]);
  await select();
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '50');
  await choose(video());
  jest.mocked(upload.fileChecksum).mockResolvedValueOnce('different');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent('mismo archivo original');
  expect(api.studioStart).not.toHaveBeenCalled();
  await save();
  expect(api.studioItem).toHaveBeenCalledWith('upload-1');
  expect(upload.transfer).toHaveBeenCalledWith(
    expect.any(File),
    expect.objectContaining({ receivedBytes: 2 }),
    2,
    expect.any(AbortSignal),
    expect.any(Function)
  );
});
it('finishes an already acknowledged upload without asking for the file again', async () => {
  await open([item({ receivedBytes: 4 })]);
  await select();
  await save();
  expect(api.studioFinish).toHaveBeenCalledWith('upload-1');
  expect(upload.transfer).not.toHaveBeenCalled();
});
it('stores drafts without publishing, then applies their visibility explicitly', async () => {
  await open([item({ status: 'READY', metadata: { ...metadata, draft: true } })]);
  await select();
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith('upload-1', expect.objectContaining({ draft: true }));
  expect(screen.getByRole('status')).toHaveTextContent('Borrador guardado');
  change('Visibilidad', 'PUBLIC');
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith('upload-1', expect.objectContaining({ draft: false }));
  expect(screen.getByRole('status')).toHaveTextContent('Cambios guardados');
});
it('can schedule an existing draft and save a new upload as draft', async () => {
  await open([
    item({
      status: 'READY',
      metadata: { ...metadata, draft: true },
    }),
  ]);
  await select();
  change('Visibilidad', 'SCHEDULED');
  change(/Programar publicación/, '2030-01-02T12:00');
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ draft: false, publishAt: expect.any(String) })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Nuevo vídeo' }));
  await choose(video());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' })));
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ draft: true, publishAt: null })
  );
});
it('normalizes legacy scheduled entries to public visibility when saved', async () => {
  await open([item({ status: 'READY', metadata: { ...metadata, publishAt: '2030-01-02T12:00:00Z' } })]);
  await select();
  await save();
  expect(screen.getByLabelText('Visibilidad')).toHaveValue('SCHEDULED');
  expect(api.studioEdit).toHaveBeenCalledWith(
    'upload-1',
    expect.objectContaining({ visibility: 'PUBLIC', draft: false })
  );
});

it('requires a future publication date before allocating or updating a scheduled upload', async () => {
  await open();
  await choose(video());
  change('Visibilidad', 'SCHEDULED');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent('fecha y hora futuras');
  change(/Programar publicación/, '2000-01-01T10:00');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent('fecha y hora futuras');
  expect(api.studioStart).not.toHaveBeenCalled();
  expect(api.studioEdit).not.toHaveBeenCalled();
});

it('uploads an explicit draft privately, restores its parameters and can later publish it', async () => {
  await open();
  await choose(video());
  change('Título', 'My draft');
  change('Descripción', 'Work in progress');
  change(/Etiquetas/, 'draft, editing');
  change('Visibilidad', 'DRAFT');
  expect(screen.getByText(/Solo tú puedes ver el borrador/)).toBeInTheDocument();
  await save();
  expect(api.studioStart).toHaveBeenCalledWith(
    'clip.mp4',
    4,
    'hash',
    expect.objectContaining({ draft: true, visibility: 'PRIVATE', publishAt: null })
  );
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ draft: true, visibility: 'PRIVATE' })
  );
  expect(screen.getByRole('status')).toHaveTextContent('Borrador guardado');
  fireEvent.click(screen.getByRole('button', { name: 'Nuevo vídeo' }));
  await select('My draft');
  expect(screen.getByLabelText('Visibilidad')).toHaveValue('DRAFT');
  expect(screen.getByLabelText('Descripción')).toHaveValue('Work in progress');
  expect(screen.getByLabelText(/Etiquetas/)).toHaveValue('draft, editing');
  change('Visibilidad', 'PUBLIC');
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ draft: false, visibility: 'PUBLIC', publishAt: null })
  );
  expect(api.studioStart).toHaveBeenCalledTimes(1);
});

it('can turn a scheduled upload into a private draft without retaining its publication date', async () => {
  await open([
    item({ status: 'READY', metadata: { ...metadata, visibility: 'PUBLIC', publishAt: '2030-01-02T12:00:00Z' } }),
  ]);
  await select();
  expect(screen.getByLabelText('Visibilidad')).toHaveValue('SCHEDULED');
  expect(screen.getByText(/Publicación:/)).toBeInTheDocument();
  change('Visibilidad', 'DRAFT');
  expect(screen.queryByLabelText(/Programar publicación/)).not.toBeInTheDocument();
  await save();
  expect(api.studioEdit).toHaveBeenLastCalledWith(
    'upload-1',
    expect.objectContaining({ draft: true, visibility: 'PRIVATE', publishAt: null })
  );
});
it('validates thumbnail size, clears selection and chooses generated or custom images', async () => {
  await open([item({ status: 'READY', thumbnails: ['auto-1', 'auto-2', 'auto-3', 'custom'] })]);
  await select();
  fireEvent.change(thumbnailInput(), { target: { files: [new File(['x'.repeat(9)], 'large.png')] } });
  expect(screen.getByRole('alert')).toHaveTextContent('hasta 5 MB');
  fireEvent.change(thumbnailInput(), { target: { files: [] } });
  fireEvent.change(thumbnailInput(), { target: { files: [new File(['png'], 'new.png')] } });
  fireEvent.click(screen.getAllByRole('radio')[1]);
  await save();
  expect(api.sendBinary).not.toHaveBeenCalled();
  expect(api.studioEdit).toHaveBeenLastCalledWith('upload-1', expect.objectContaining({ thumbnail: 'auto-2' }));
  expect(screen.getByAltText('Personalizada')).toHaveAttribute(
    'src',
    'other/studio/videos/upload-1/thumbnail/custom.jpg'
  );
});
it('cancels a selected or not-yet-started upload without deleting other entries', async () => {
  await open([item(), item({ id: 'other', metadata: { ...metadata, title: 'Other' } })]);
  await choose(video());
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar subida' })));
  expect(api.studioCancel).not.toHaveBeenCalled();
  await select();
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar subida' })));
  expect(api.studioCancel).toHaveBeenCalledWith('upload-1');
  expect(screen.getByRole('button', { name: 'Other' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('cancelada');
});
it('aborts hashing before a server upload exists and ignores duplicate submissions', async () => {
  await open();
  await choose(video());
  const hash = deferred<string>();
  jest.mocked(upload.fileChecksum).mockReturnValueOnce(hash.promise);
  submit();
  submit();
  expect(screen.getByRole('button', { name: 'Un momento…' })).toBeDisabled();
  fireEvent.dragOver(document.querySelector('.studio-drop')!);
  await choose(video()); // Busy file selections are ignored.
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar subida' }));
  await act(async () => hash.resolve('hash'));
  expect(api.studioStart).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent('cancelada');
});
it('cancels an active transfer after an id is allocated', async () => {
  await open();
  await choose(video());
  jest
    .mocked(upload.transfer)
    .mockImplementationOnce(
      (_file, _item, _bytes, signal) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
        )
    );
  await act(async () => submit());
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar subida' }));
  await act(async () => {});
  expect(api.studioCancel).toHaveBeenCalledWith('upload-1');
  expect(screen.getByRole('status')).toHaveTextContent('cancelada');
});
it('retains the selected upload and reports failure if cancellation cannot reach the server', async () => {
  await open([item()]);
  await select();
  jest.mocked(api.studioCancel).mockRejectedValueOnce(new Error('Cancel failed'));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar subida' })));
  expect(screen.getByRole('alert')).toHaveTextContent('Cancel failed');
});
it('reports cancellation errors for an active upload', async () => {
  await open();
  await choose(video());
  jest
    .mocked(upload.transfer)
    .mockImplementationOnce(
      (_f, _i, _b, signal) =>
        new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('Aborted'))))
    );
  jest.mocked(api.studioCancel).mockRejectedValueOnce(new Error('Active cancel failed'));
  await act(async () => submit());
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar subida' }));
  await act(async () => {});
  expect(screen.getByRole('alert')).toHaveTextContent('Active cancel failed');
});
it('reports failed operations and redirects an expired session to login', async () => {
  await open();
  await choose(video());
  jest.mocked(api.studioStart).mockRejectedValueOnce('untyped error');
  await save();
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo completar');
  jest.mocked(api.studioStart).mockRejectedValueOnce(new ApiError('Expired', 401));
  await save();
  expect(window.location.hash).toBe('#/login?next=studio');
});
it('displays errors from the initial list and limits requests', async () => {
  jest.mocked(api.studioList).mockRejectedValueOnce(new Error('List unavailable'));
  jest.mocked(api.studioLimits).mockRejectedValueOnce(new Error('Limits unavailable'));
  await open();
  expect(screen.getByRole('alert')).toHaveTextContent('Limits unavailable');
  expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  await save();
  expect(api.studioStart).not.toHaveBeenCalled();
});
it('ignores list and limits completions after unmount, including errors', async () => {
  const list = deferred<Item[]>();
  const policy = deferred<typeof limits>();
  jest.mocked(api.studioList).mockReturnValueOnce(list.promise);
  jest.mocked(api.studioLimits).mockReturnValueOnce(policy.promise);
  const view = await open();
  view.unmount();
  await act(async () => {
    list.resolve([]);
    policy.resolve(limits);
  });
});
it('ignores rejected initial requests after unmount', async () => {
  const list = deferred<Item[]>();
  const policy = deferred<typeof limits>();
  jest.mocked(api.studioList).mockReturnValueOnce(list.promise);
  jest.mocked(api.studioLimits).mockReturnValueOnce(policy.promise);
  const view = await open();
  view.unmount();
  await act(async () => {
    list.reject(new Error('late'));
    policy.reject(new Error('late'));
  });
});
it('polls processing jobs, announces their completion and clears the interval on exit', async () => {
  const current = item({ status: 'PROCESSING' });
  const view = await open([
    current,
    item({ id: 'queued', status: 'QUEUED', metadata: { ...metadata, title: 'Queued job' } }),
  ]);
  expect(screen.getAllByText('Se procesa en segundo plano.')).toHaveLength(2);
  store.set(current.id, { ...current, status: 'READY', thumbnails: ['auto-1'] });
  store.set(
    'queued',
    item({ id: 'queued', status: 'ERROR', failure: 'Broken file', metadata: { ...metadata, title: 'Queued job' } })
  );
  await act(async () => jest.advanceTimersByTime(2500));
  expect(screen.getByRole('status')).toHaveTextContent('Listo');
  expect(screen.getByRole('status')).toHaveTextContent('Error');
  await select('Queued job');
  expect(screen.getByRole('alert')).toHaveTextContent('Broken file');
  view.unmount();
  const calls = jest.mocked(api.studioList).mock.calls.length;
  await act(async () => jest.advanceTimersByTime(5000));
  expect(api.studioList).toHaveBeenCalledTimes(calls);
});
