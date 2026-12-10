import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { api } from '../../auth/api';
import { useCategories } from '../useCategories';
import { matchesCategory } from '../categoryFilter';
import { CategoryBar } from '../../components/home/CategoryBar';
import { video, deferred } from '../../../test-support/videoFixtures';
import type { Category } from '../../data/home';

jest.mock('../../auth/api', () => ({ api: jest.fn() }));
beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(api).mockResolvedValue([{ id: '7', label: 'Science & technology' }]);
});

it('loads database categories and adds only the universal Todos option', async () => {
  const hook = renderHook(() => useCategories('/'));
  expect(hook.result.current.loading).toBe(true);
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.categories).toEqual([
    { id: 'all', label: 'Todos' },
    { id: '7', label: 'Science & technology' },
  ]);
  expect(api).toHaveBeenCalledWith('/catalog/categories');
});

it('reports failures and recovers after retry, including empty databases', async () => {
  jest.mocked(api).mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
  const hook = renderHook(() => useCategories());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.error).toBe('No se pudieron cargar las categorías.');
  act(() => hook.result.current.reload());
  await waitFor(() => expect(hook.result.current.error).toBe(''));
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  expect(hook.result.current.categories).toEqual([{ id: 'all', label: 'Todos' }]);
});

it.each(['resolve', 'reject'] as const)(
  'ignores stale requests that %s after changing route or unmounting',
  async (completion) => {
    const old = deferred<Category[]>();
    jest.mocked(api).mockReturnValueOnce(old.promise);
    const hook = renderHook(({ route }) => useCategories(route), { initialProps: { route: '/studio' } });
    hook.rerender({ route: '/' });
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    await act(async () => {
      if (completion === 'resolve') old.resolve([{ id: '99', label: 'Old' }]);
      else old.reject('offline');
      await old.promise.catch(() => undefined);
    });
    expect(hook.result.current.categories).not.toContainEqual({ id: '99', label: 'Old' });
    expect(hook.result.current.error).toBe('');
    hook.unmount();
  }
);

it('matches every assigned category and keeps uncategorized videos under Todos', () => {
  const assigned = { ...video, categoryId: 'legacy', categoryIds: ['7', '8'] };
  expect(matchesCategory(assigned, '7')).toBe(true);
  expect(matchesCategory(assigned, '8')).toBe(true);
  expect(matchesCategory(assigned, '9')).toBe(false);
  expect(matchesCategory({ ...assigned, categoryIds: [] }, 'all')).toBe(true);
  expect(matchesCategory({ ...assigned, categoryIds: [] }, '7')).toBe(false);
  expect(matchesCategory(video, video.categoryId)).toBe(true);
  expect(matchesCategory({ ...video, categoryId: 'legacy' }, 'legacy')).toBe(true);
  expect(matchesCategory(video, 'missing')).toBe(false);
});

it('renders database labels, exposes selection, loading, errors and retry', () => {
  const select = jest.fn();
  const retry = jest.fn();
  const view = render(
    <CategoryBar
      categories={[{ id: '7', label: 'science & technology' }]}
      selected="7"
      onSelect={select}
      loading
      error="Could not load"
      onRetry={retry}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Science & Technology' }));
  expect(select).toHaveBeenCalledWith('7');
  expect(screen.getByRole('button', { name: 'Science & Technology' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('status')).toHaveTextContent('Cargando');
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load');
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar categorías' }));
  expect(retry).toHaveBeenCalledTimes(1);
  view.rerender(<CategoryBar categories={[{ id: 'all', label: 'Todos' }]} selected="7" onSelect={select} />);
  expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'false');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  view.rerender(<CategoryBar categories={[]} selected="all" onSelect={select} error="Error" />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
