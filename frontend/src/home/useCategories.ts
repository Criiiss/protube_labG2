import { useEffect, useState } from 'react';
import { api } from '../auth/api';
import type { Category } from '../data/home';

const all: Category = { id: 'all', label: 'Todos' };

export function useCategories(route?: string) {
  const [categories, setCategories] = useState<Category[]>([all]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api<Category[]>('/catalog/categories')
      .then((data) => {
        if (active) setCategories([all, ...data]);
      })
      .catch(() => {
        if (active) setError('No se pudieron cargar las categorías.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [route, revision]);
  return { categories, loading, error, reload: () => setRevision((value) => value + 1) };
}
