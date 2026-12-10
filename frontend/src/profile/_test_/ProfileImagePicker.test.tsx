import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfileImagePicker from '../ProfileImagePicker';

it('ignores a cancelled selection and disables the picker while busy', () => {
  const onChange = jest.fn();
  render(<ProfileImagePicker label="Avatar" value={null} aspectRatio="avatar" disabled onChange={onChange} />);
  const input = document.getElementById('profile-image-avatar')!;
  expect(input).toBeDisabled();
  fireEvent.change(input, { target: { files: null } });
  fireEvent.change(input, { target: { files: [] } });
  expect(onChange).not.toHaveBeenCalled();
});

it.each(['image/png', 'image/jpeg', 'image/webp'])('reads valid %s images into a preview URL', async (type) => {
  const onChange = jest.fn();
  render(<ProfileImagePicker label="Avatar" value={null} aspectRatio="avatar" onChange={onChange} />);
  fireEvent.change(document.getElementById('profile-image-avatar')!, {
    target: { files: [new File(['image'], 'avatar', { type })] },
  });
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^data:image\//)));
});

it('accepts the 5 MB boundary and handles a reader error or non-string result', () => {
  const onChange = jest.fn();
  const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});
  const read = jest.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
    Object.defineProperty(this, 'result', { value: new ArrayBuffer(1), configurable: true });
    this.onload?.(new ProgressEvent('load') as ProgressEvent<FileReader>);
    this.onerror?.(new ProgressEvent('error') as ProgressEvent<FileReader>);
  });
  render(<ProfileImagePicker label="Banner" value="preview" aspectRatio="banner" onChange={onChange} />);
  fireEvent.change(document.getElementById('profile-image-banner')!, {
    target: { files: [new File([new Uint8Array(5 * 1024 * 1024)], 'banner.png', { type: 'image/png' })] },
  });
  expect(read).toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledWith('No se ha podido leer la imagen seleccionada.');
  expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
  read.mockRestore();
  alert.mockRestore();
});
