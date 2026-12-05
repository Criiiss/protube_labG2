import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ProfileEditForm from '../ProfileEditForm';
import { profile } from '../../../test-support/profileFixtures';

const callbacks = () => ({
  onSaveProfile: jest.fn().mockResolvedValue(undefined),
  onSaveUsername: jest.fn().mockResolvedValue(undefined),
  onRemoveAvatar: jest.fn().mockResolvedValue(undefined),
  onRemoveBanner: jest.fn().mockResolvedValue(undefined),
  onCancel: jest.fn(),
});

function fields() {
  return {
    name: screen.getByRole('textbox', { name: /Nombre del canal/ }),
    username: screen.getByRole('textbox', { name: /Nombre de usuario/ }),
    biography: screen.getByRole('textbox', { name: /Biografía/ }),
  };
}

it.each([
  ['name', ' ', 'El nombre del canal es obligatorio.'],
  ['name', 'x'.repeat(51), 'El nombre no puede superar los 50 caracteres.'],
  ['username', 'ab', 'El nombre de usuario debe tener entre 3 y 20 caracteres.'],
  ['username', 'x'.repeat(21), 'El nombre de usuario debe tener entre 3 y 20 caracteres.'],
  ['username', 'invalid!', 'El nombre de usuario solo puede contener letras minúsculas, números y guiones bajos.'],
  ['biography', 'x'.repeat(251), 'La biografía no puede superar los 250 caracteres.'],
] as const)('rejects invalid %s before saving: %s', async (field, value, message) => {
  const props = callbacks();
  render(<ProfileEditForm profile={profile} {...props} />);
  fireEvent.change(fields()[field], { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(props.onSaveProfile).not.toHaveBeenCalled();
  expect(props.onSaveUsername).not.toHaveBeenCalled();
});

it('saves trimmed metadata then a normalized username and exits', async () => {
  const props = callbacks();
  render(<ProfileEditForm profile={profile} {...props} />);
  fireEvent.change(fields().name, { target: { value: ' New channel ' } });
  fireEvent.change(fields().username, { target: { value: ' NEW_OWNER ' } });
  fireEvent.change(fields().biography, { target: { value: ' Bio ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(props.onCancel).toHaveBeenCalled());
  expect(props.onSaveProfile).toHaveBeenCalledWith({
    displayName: 'New channel',
    biography: 'Bio',
    avatarUrl: null,
    bannerUrl: null,
  });
  expect(props.onSaveUsername).toHaveBeenCalledWith('new_owner');
  expect(props.onSaveProfile.mock.invocationCallOrder[0]).toBeLessThan(
    props.onSaveUsername.mock.invocationCallOrder[0]
  );
});

it('keeps an unchanged username and saves blank biography as null', async () => {
  const props = callbacks();
  render(<ProfileEditForm profile={{ ...profile, biography: null }} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(props.onCancel).toHaveBeenCalled());
  expect(props.onSaveProfile).toHaveBeenCalledWith(expect.objectContaining({ biography: null }));
  expect(props.onSaveUsername).not.toHaveBeenCalled();
});

it.each([new Error('Server error'), 'offline'])(
  'retains the editor and draft after a save failure: %s',
  async (failure) => {
    const props = callbacks();
    props.onSaveProfile.mockRejectedValue(failure);
    render(<ProfileEditForm profile={profile} {...props} />);
    fireEvent.change(fields().name, { target: { value: 'Draft name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      failure instanceof Error ? failure.message : 'No se han podido guardar los cambios.'
    );
    expect(fields().name).toHaveValue('Draft name');
    expect(props.onCancel).not.toHaveBeenCalled();
  }
);

it('refreshes form values when a different profile is received', () => {
  const props = callbacks();
  const view = render(<ProfileEditForm profile={profile} {...props} />);
  view.rerender(
    <ProfileEditForm profile={{ ...profile, displayName: null, biography: null, username: 'other' }} {...props} />
  );
  expect(fields().name).toHaveValue('');
  expect(fields().biography).toHaveValue('');
  expect(fields().username).toHaveValue('other');
});

it('removes both images and includes the cleared values in the saved metadata', async () => {
  const props = callbacks();
  const { container } = render(
    <ProfileEditForm profile={{ ...profile, avatarUrl: 'avatar', bannerUrl: 'banner' }} {...props} />
  );
  for (const selector of ['.profile-image-picker--avatar', '.profile-image-picker--banner']) {
    fireEvent.click(
      within(container.querySelector(selector)! as HTMLElement).getByRole('button', { name: 'Eliminar' })
    );
  }
  await waitFor(() => expect(screen.queryAllByRole('img')).toHaveLength(0));
  expect(props.onRemoveAvatar).toHaveBeenCalledTimes(1);
  expect(props.onRemoveBanner).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() =>
    expect(props.onSaveProfile).toHaveBeenCalledWith(expect.objectContaining({ avatarUrl: null, bannerUrl: null }))
  );
});

it('disables the editor while saving and supports cancellation when idle', () => {
  const props = callbacks();
  const view = render(<ProfileEditForm profile={profile} saving={true} {...props} />);
  for (const field of Object.values(fields())) expect(field).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Guardando...' })).toBeDisabled();
  for (const button of screen.getAllByRole('button', { name: 'Cancelar' })) expect(button).toBeDisabled();
  view.rerender(<ProfileEditForm profile={profile} {...props} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar' })[0]);
  expect(props.onCancel).toHaveBeenCalledTimes(1);
});
