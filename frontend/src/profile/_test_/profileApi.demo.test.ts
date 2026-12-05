import * as api from '../profileApi';

jest.mock('../../utils/Env', () => ({ getEnv: () => ({ PROFILE_DEMO: true }) }));

beforeEach(() => {
  localStorage.clear();
  fetchMock.resetMocks();
});

it('initializes a demo profile once and loads the stored profile for the requested user', async () => {
  const first = await api.getMyProfile(9);
  expect(first).toMatchObject({ userId: 9, username: 'protube_creator' });
  const stored = JSON.parse(localStorage.getItem('protube-demo-profile')!);
  localStorage.setItem('protube-demo-profile', JSON.stringify({ ...stored, displayName: 'Stored name' }));
  await expect(api.getMyProfile(10)).resolves.toMatchObject({ userId: 10, displayName: 'Stored name' });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('persists profile edits, username, privacy and image removal without a server', async () => {
  const data = { displayName: 'Updated', biography: 'Bio', avatarUrl: 'avatar', bannerUrl: 'banner' };
  await expect(api.updateProfile(1, data)).resolves.toMatchObject(data);
  await expect(api.changeUsername(1, { username: 'new_name' })).resolves.toMatchObject({
    username: 'new_name',
    displayName: 'Updated',
  });
  await expect(
    api.updatePrivacy(1, { subscriptionsVisibility: 'PRIVATE', likedVideosVisibility: 'PUBLIC' })
  ).resolves.toMatchObject({ subscriptionsVisibility: 'PRIVATE', likedVideosVisibility: 'PUBLIC' });
  await expect(api.removeAvatar(1)).resolves.toMatchObject({ avatarUrl: null, bannerUrl: 'banner' });
  await expect(api.removeBanner(1)).resolves.toMatchObject({ avatarUrl: null, bannerUrl: null });
  await expect(api.getMyProfile(1)).resolves.toMatchObject({ username: 'new_name', avatarUrl: null, bannerUrl: null });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('returns a separate public demo profile using the requested username', async () => {
  await expect(api.getPublicProfile('another')).resolves.toMatchObject({ username: 'another', userId: 2 });
  expect(localStorage.getItem('protube-demo-profile')).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
