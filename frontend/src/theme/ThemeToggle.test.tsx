import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeToggle } from './ThemeToggle';

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => jest.restoreAllMocks());

it('starts in the existing dark theme and toggles both ways while storing the choice', () => {
  render(<ThemeToggle />);
  const button = screen.getByRole('button', { name: 'Activar modo diurno' });
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(button).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(button);
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(document.documentElement.style.colorScheme).toBe('light');
  expect(localStorage.getItem('protube-theme')).toBe('light');
  expect(button).toHaveAccessibleName('Activar modo nocturno');
  expect(button).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(button);
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem('protube-theme')).toBe('dark');
});

it('restores a saved day theme on the next visit', () => {
  localStorage.setItem('protube-theme', 'light');
  render(<ThemeToggle />);
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.getByRole('button', { name: 'Activar modo nocturno' })).toBeInTheDocument();
});

it('ignores unknown stored values', () => {
  localStorage.setItem('protube-theme', 'invalid');
  render(<ThemeToggle />);
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('works when browser storage is unavailable', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  render(<ThemeToggle />);
  fireEvent.click(screen.getByRole('button', { name: 'Activar modo diurno' }));
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('synchronizes other tabs and clears the listener on exit', () => {
  const remove = jest.spyOn(window, 'removeEventListener');
  const view = render(<ThemeToggle />);
  localStorage.setItem('protube-theme', 'light');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'other' })));
  expect(document.documentElement.dataset.theme).toBe('dark');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'protube-theme' })));
  expect(document.documentElement.dataset.theme).toBe('light');
  localStorage.clear();
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: null })));
  expect(document.documentElement.dataset.theme).toBe('dark');
  view.unmount();
  expect(remove).toHaveBeenCalledWith('storage', expect.any(Function));
});
