import { fireEvent, render, screen } from '@testing-library/react';
import ProfileHeader from '../ProfileHeader';
import { profile } from '../../../test-support/profileFixtures';

jest.mock('../../utils/Env', () => ({ getEnv: () => ({ MEDIA_BASE_URL: 'https://media.test' }) }));

it.each(['http://image.test/a', 'https://image.test/a', 'data:image/png;base64,abc', '/images/a.png'])(
  'resolves banner and avatar paths: %s',
  (url) => {
    const expected = url.startsWith('/') ? `https://media.test${url}` : url;
    render(<ProfileHeader profile={{ ...profile, bannerUrl: url, avatarUrl: url }} isOwner={false} />);
    expect(screen.getByRole('img', { name: /Banner del canal/ })).toHaveStyle({
      backgroundImage: `url("${expected}")`,
    });
    const avatar = screen.getByRole('img', { name: /Foto de perfil/ });
    expect(avatar).toHaveAttribute('src', expected);
    fireEvent.error(avatar);
    expect(avatar).toHaveAttribute('src', '/protube-imago-removebg-preview.png');
  }
);

it.each([
  [null, 'first_last', 'FL'],
  [' ', 'first', 'F'],
  [null, '', '?'],
  ['Mary Ann Smith', 'user', 'MA'],
] as const)('renders initials and missing metadata: %s / %s', (displayName, username, initials) => {
  const { container } = render(
    <ProfileHeader
      profile={{ ...profile, displayName, username, biography: null, createdAt: 'invalid' }}
      isOwner={true}
    />
  );
  expect(container.querySelector('.profile-avatar-initials')).toHaveTextContent(initials);
  expect(screen.getByText('Este canal todavía no tiene una biografía.')).toBeInTheDocument();
  expect(screen.getByText(/Fecha no disponible/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Editar perfil' })).not.toBeInTheDocument();
  if (!displayName) expect(screen.getByRole('heading')).toHaveTextContent('Canal sin nombre');
});

it('shows valid metadata and only allows owners with a callback to edit', () => {
  const edit = jest.fn();
  const view = render(<ProfileHeader profile={profile} isOwner={true} onEdit={edit} />);
  expect(screen.getByText(/enero de 2026/)).toBeInTheDocument();
  expect(screen.getByText('About the channel')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Editar perfil' }));
  expect(edit).toHaveBeenCalledTimes(1);
  view.rerender(<ProfileHeader profile={profile} isOwner={false} onEdit={edit} />);
  expect(screen.queryByRole('button', { name: 'Editar perfil' })).not.toBeInTheDocument();
});
