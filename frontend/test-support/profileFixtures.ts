import type { MyProfile } from '../src/profile/types';

export const profile: MyProfile = {
  userId: 1,
  username: 'owner',
  displayName: 'Owner Name',
  biography: 'About the channel',
  avatarUrl: null,
  bannerUrl: null,
  createdAt: '2026-01-02T12:00:00Z',
  subscriptionsVisibility: 'PUBLIC',
  likedVideosVisibility: 'PRIVATE',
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
