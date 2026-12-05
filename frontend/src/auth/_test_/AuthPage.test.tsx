import { TextEncoder } from 'node:util';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthPage } from '../AuthPage';
import { api, ApiError } from '../api';

jest.mock('../api', () => ({ ...jest.requireActual('../api'), api: jest.fn() }));
jest.mock('../Turnstile', () => ({
  Turnstile: ({ onToken, resetKey }: { onToken: (token: string) => void; resetKey: number }) => (
    <button type="button" data-reset={resetKey} onClick={() => onToken('answer')}>
      Completar Turnstile
    </button>
  ),
}));
const request = jest.mocked(api);
const user = { id: 8, username: 'test_user', displayName: 'Test', avatarUrl: null };
const onLogin = jest.fn();
const fill = (name: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(name, { exact: true }), { target: { value } });
const submit = () => fireEvent.submit(document.querySelector('form')!);

beforeAll(() => Object.defineProperty(globalThis, 'TextEncoder', { value: TextEncoder }));
beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState(null, '', '/#/login');
  request.mockImplementation(async (path) => {
    if (path === '/auth/config') return { minimumAge: 13, googleEnabled: false, turnstileSiteKey: 'site-key' };
    if (path === '/auth/login' || path === '/auth/google/complete') return user;
    return { message: 'Solicitud completada' };
  });
});
async function open(mode: string) {
  render(<AuthPage mode={mode} onLogin={onLogin} />);
  await act(async () => {});
}
function registrationFields() {
  fill('Nombre', 'Test User');
  fill(/^Nombre de usuario/, 'test_user');
  fill('Email', 'test@example.com');
  fill(/^Contraseña/, 'ValidPass1');
  fill(/^Confirmar contraseña/, 'ValidPass1');
  fill(/^Fecha de nacimiento/, '2000-01-01');
  fireEvent.click(screen.getByRole('button', { name: 'Completar Turnstile' }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Acepto/ }));
}

describe('Authentication pages', () => {
  it('rejects programmatic registration submissions without a Turnstile token', async () => {
    await open('register');
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Completa la comprobación de seguridad.');
    expect(request).not.toHaveBeenCalledWith('/auth/register', expect.anything());
  });
  it.each(['/#/login', '/#/login?next=studio', '/#/login?redirect=%2Flibrary'])(
    'signs in and returns to the requested internal page: %s',
    async (hash) => {
      window.history.replaceState(null, '', hash);
      await open('login');
      expect(screen.getByText('El acceso con Google aún no está configurado.')).toBeInTheDocument();
      fill('Email o nombre de usuario', 'test_user');
      fill('Contraseña', 'ValidPass1');
      fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
      expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text');
      fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
      fireEvent.click(screen.getByRole('checkbox', { name: /Recordarme/ }));
      submit();
      await waitFor(() => expect(onLogin).toHaveBeenCalledWith(user));
      expect(request).toHaveBeenCalledWith('/auth/login', expect.objectContaining({ remember: true }));
      expect(window.location.hash).toBe(
        hash.includes('studio') ? '#/studio' : hash.includes('redirect') ? '#/library' : '#/'
      );
    }
  );
  it('submits a nonpersistent login and shows Google failures and field errors', async () => {
    window.history.replaceState(null, '', '/#/login?error=google');
    request.mockImplementation(async (path) => {
      if (path === '/auth/config') return { minimumAge: 13, googleEnabled: true };
      throw new ApiError('Invalid credentials', 401, { password: 'Try again' });
    });
    await open('login');
    expect(screen.getByRole('link', { name: 'Continuar con Google' })).toHaveAttribute('href', 'other/auth/google');
    expect(screen.getByText(/No se pudo completar Google/)).toBeInTheDocument();
    fill('Email o nombre de usuario', 'test_user');
    fill('Contraseña', 'wrong');
    submit();
    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    expect(screen.getByText('Try again')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/auth/login', expect.objectContaining({ remember: false }));
    expect(onLogin).not.toHaveBeenCalled();
  });
  it('keeps the form busy while the login request is pending', async () => {
    await open('login');
    let resolve!: (value: unknown) => void;
    request.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    submit();
    expect(screen.getByRole('button', { name: 'Un momento…' })).toBeDisabled();
    await act(async () => resolve(user));
    expect(onLogin).toHaveBeenCalledWith(user);
  });
  it('validates registration before sending any credentials', async () => {
    await open('register');
    submit();
    expect(screen.queryByText('Las contraseñas no coinciden.')).not.toBeInTheDocument();
    expect(screen.getByText(/Debes tener al menos 13/)).toBeInTheDocument();
    expect(screen.getByText(/Debes aceptar los términos/)).toBeInTheDocument();
    expect(request).not.toHaveBeenCalledWith('/auth/register', expect.anything());
    registrationFields();
    fill('Confirmar contraseña', 'different');
    submit();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeInTheDocument();
    fill(/^Confirmar contraseña/, 'ValidPass1');
    submit();
    expect(await screen.findByText('Solicitud completada')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(
      '/auth/register',
      expect.objectContaining({
        username: 'test_user',
        password: 'ValidPass1',
        acceptTerms: true,
        captcha: 'answer',
        token: null,
      })
    );
    expect(screen.getByRole('button', { name: 'Completar Turnstile' })).toHaveAttribute('data-reset', '1');
    expect(screen.getByLabelText('Nombre', { exact: true })).toHaveValue('');
  });
  it('reports server validation errors and refreshes the captcha after failed registration', async () => {
    await open('register');
    registrationFields();
    request.mockRejectedValueOnce(new ApiError('Duplicate email', 409, { email: 'Already registered' }));
    submit();
    expect(await screen.findByText('Already registered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Completar Turnstile' })).toHaveAttribute('data-reset', '1');
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Completar Turnstile' })).toBeInTheDocument();
  });
  it('shows recoverable configuration and captcha connection failures', async () => {
    request.mockRejectedValue(new Error('offline'));
    await open('register');
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar la comprobación de seguridad.');
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeDisabled();
    await act(async () => {});
  });
  it.each(['forgot', 'resend'])('requests a generic %s email without exposing account state', async (mode) => {
    await open(mode);
    fill('Email', 'test@example.com');
    submit();
    expect(await screen.findByText('Solicitud completada')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(
      '/auth/' + mode,
      expect.objectContaining({ email: 'test@example.com', acceptTerms: false })
    );
  });
  it('handles an unexpected request error without navigating away', async () => {
    await open('forgot');
    request.mockRejectedValueOnce(new Error('unexpected'));
    submit();
    expect(await screen.findByText('No se pudo completar la solicitud.')).toBeInTheDocument();
    expect(onLogin).not.toHaveBeenCalled();
  });
  it.each(['verify', 'reset'])('disables %s without a token and offers a replacement link', async (mode) => {
    await open(mode);
    expect(
      screen.getByRole('button', { name: mode === 'verify' ? 'Verificar email' : 'Guardar contraseña' })
    ).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Solicitar un nuevo enlace' })).toHaveAttribute(
      'href',
      mode === 'verify' ? '#/resend' : '#/forgot'
    );
  });
  it.each(['verify', 'reset'])('consumes a %s token and removes it from browser history', async (mode) => {
    window.history.replaceState(null, '', '/#/' + mode + '?token=single-use-token');
    await open(mode);
    if (mode === 'reset') {
      fill('Contraseña', 'NewPassword2');
      fill('Confirmar contraseña', 'NewPassword2');
    }
    submit();
    expect(await screen.findByText('Solicitud completada')).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith('/auth/' + mode, expect.objectContaining({ token: 'single-use-token' }));
    expect(window.location.hash).toBe('#/' + mode);
  });
  it.each(['/#/google-register', '/#/google-register?redirect=%2Flibrary'])(
    'completes Google signup after age and terms validation: %s',
    async (hash) => {
      window.history.replaceState(null, '', hash);
      await open('google-register');
      fill('Nombre de usuario', 'google_user');
      fill('Fecha de nacimiento (mínimo 13 años)', '2000-01-01');
      fireEvent.click(screen.getByRole('checkbox', { name: /Acepto/ }));
      submit();
      await waitFor(() => expect(onLogin).toHaveBeenCalledWith(user));
      expect(request).toHaveBeenCalledWith('/auth/google/complete', expect.objectContaining({ acceptTerms: true }));
      expect(window.location.hash).toBe(hash.includes('redirect') ? '#/library' : '#/');
    }
  );
  it('falls back to the login introduction for an unknown mode', async () => {
    await open('unknown');
    expect(screen.getByRole('heading', { name: 'Te estábamos esperando.' })).toBeInTheDocument();
  });
});
