import type { Video } from '../data/home';

export function matchesCategory(video: Video, category: string): boolean {
  if (category === 'all') return true;
  return video.categoryIds ? video.categoryIds.includes(category) : video.categoryId === category;
}
