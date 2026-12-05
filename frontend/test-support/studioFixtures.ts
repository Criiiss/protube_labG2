import type { Item, Metadata } from '../src/studio/api';

export const metadata: Metadata = {
  title: 'Vídeo de prueba',
  description: 'Descripción',
  tags: ['test'],
  category: 'music',
  language: 'es',
  ageRestricted: false,
  commentsAllowed: true,
  visibility: 'PRIVATE',
  publishAt: null,
  draft: false,
  thumbnail: 'auto-1',
};
export const item = (changes: Partial<Item> = {}): Item => ({
  id: 'upload-1',
  filename: 'clip.mp4',
  checksum: 'hash',
  totalBytes: 4,
  receivedBytes: 0,
  status: 'UPLOADING',
  duration: 0,
  failure: null,
  finishedAt: null,
  metadata: { ...metadata },
  thumbnails: [],
  ...changes,
});
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
