import type { Category } from '../../data/home';

export function CategoryBar({
  categories,
  selected,
  onSelect,
  loading = false,
  error = '',
  onRetry,
}: {
  categories: Category[];
  selected: string;
  onSelect: (id: string) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  return (
    <nav className="category-bar" aria-label="Categorías de vídeo">
      {categories.map((category) => (
        <button
          key={category.id}
          className={`category-chip ${selected === category.id ? 'selected' : ''}`}
          aria-pressed={selected === category.id}
          onClick={() => onSelect(category.id)}
        >
          {category.label.replace(
            /(^\s*|&\s*)(\p{L})/gu,
            (_, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase('es')
          )}
        </button>
      ))}
      {loading && (
        <span className="form-hint" role="status">
          Cargando categorías…
        </span>
      )}
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
      {error && onRetry && (
        <button className="category-chip" type="button" onClick={onRetry}>
          Reintentar categorías
        </button>
      )}
    </nav>
  );
}
