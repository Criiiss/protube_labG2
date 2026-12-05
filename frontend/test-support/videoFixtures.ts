import type { Video } from '../src/data/home';

export const video: Video = {
  id: 'clip/a & b',
  title: 'Test video',
  channel: 'first_last',
  views: '10 visualizaciones',
  published: 'hace 2 días',
  duration: '1:30',
  categoryId: 'all',
  thumbnail: '/media/cover.png',
  videoUrl: '/media/clip.mp4',
  description: ' Video description ',
};

export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}
