import { act, fireEvent, render, screen } from '@testing-library/react';
import { Turnstile } from '../Turnstile';

type Options = Parameters<NonNullable<Window['turnstile']>['render']>[1];
const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let options: Options;
let sdk: NonNullable<Window['turnstile']>;

beforeEach(() => {
  document.querySelectorAll(`script[src="${scriptUrl}"]`).forEach((script) => script.remove());
  delete window.turnstile;
  sdk = {
    render: jest.fn((_node, value) => {
      options = value;
      return 'widget-id';
    }),
    remove: jest.fn(),
  };
});

it('loads the official script, renders a dark registration widget and removes it on exit', () => {
  const token = jest.fn();
  const view = render(<Turnstile siteKey="public-key" onToken={token} resetKey={0} />);
  const script = document.querySelector(`script[src="${scriptUrl}"]`)!;
  window.turnstile = sdk;
  fireEvent.load(script);
  expect(options).toMatchObject({ sitekey: 'public-key', action: 'register', theme: 'dark', language: 'es' });
  act(() => options.callback('valid-token'));
  expect(token).toHaveBeenLastCalledWith('valid-token');
  act(() => options['expired-callback']());
  expect(token).toHaveBeenLastCalledWith('');
  view.unmount();
  expect(sdk.remove).toHaveBeenCalledWith('widget-id');
});

it.each(['error-callback', 'timeout-callback'] as const)('clears tokens on %s and supports retry', (callback) => {
  window.turnstile = sdk;
  const token = jest.fn();
  render(<Turnstile siteKey="key" onToken={token} resetKey={0} />);
  act(() => options.callback('token'));
  act(() => options[callback]());
  expect(token).toHaveBeenLastCalledWith('');
  expect(screen.getByRole('alert')).toHaveTextContent('Reinténtalo');
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar comprobación' }));
  expect(sdk.remove).toHaveBeenCalledWith('widget-id');
  expect(sdk.render).toHaveBeenCalledTimes(2);
  act(() => options.callback('new-token'));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('resets the widget when the form consumes a token and uses the latest callback', () => {
  window.turnstile = sdk;
  const old = jest.fn();
  const current = jest.fn();
  const view = render(<Turnstile siteKey="key" onToken={old} resetKey={0} />);
  view.rerender(<Turnstile siteKey="key" onToken={current} resetKey={1} />);
  expect(sdk.remove).toHaveBeenCalledWith('widget-id');
  act(() => options.callback('new'));
  expect(current).toHaveBeenLastCalledWith('new');
});

it('ignores callbacks after unmount', () => {
  window.turnstile = sdk;
  const token = jest.fn();
  const view = render(<Turnstile siteKey="key" onToken={token} resetKey={0} />);
  view.unmount();
  token.mockClear();
  act(() => {
    options.callback('late');
    options['error-callback']();
    options['expired-callback']();
  });
  expect(token).not.toHaveBeenCalled();
});

it('recovers from script loading errors without injecting duplicate scripts', () => {
  const view = render(
    <>
      <Turnstile siteKey="key" onToken={jest.fn()} resetKey={0} />
      <Turnstile siteKey="key" onToken={jest.fn()} resetKey={0} />
    </>
  );
  expect(document.querySelectorAll(`script[src="${scriptUrl}"]`)).toHaveLength(1);
  fireEvent.error(document.querySelector(`script[src="${scriptUrl}"]`)!);
  expect(screen.getAllByRole('alert')).toHaveLength(2);
  fireEvent.click(screen.getAllByRole('button', { name: 'Reintentar comprobación' })[0]);
  window.turnstile = sdk;
  fireEvent.load(document.querySelector(`script[src="${scriptUrl}"]`)!);
  expect(sdk.render).toHaveBeenCalledTimes(1);
  view.unmount();
});

it('shows a recoverable error if the script has no API or widget rendering fails', () => {
  const view = render(<Turnstile siteKey="key" onToken={jest.fn()} resetKey={0} />);
  fireEvent.load(document.querySelector(`script[src="${scriptUrl}"]`)!);
  expect(screen.getByRole('alert')).toBeInTheDocument();
  window.turnstile = sdk;
  jest.mocked(sdk.render).mockImplementationOnce(() => {
    throw new Error('SDK failure');
  });
  view.rerender(<Turnstile siteKey="another-key" onToken={jest.fn()} resetKey={0} />);
  expect(screen.getByRole('alert')).toBeInTheDocument();
});
