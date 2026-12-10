export const formatNumber = (value: number) =>
  new Intl.NumberFormat('es-ES', { maximumFractionDigits: Math.abs(value) < 10 ? 1 : 0 }).format(value);

export const formatDuration = (seconds: number) => {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
};
