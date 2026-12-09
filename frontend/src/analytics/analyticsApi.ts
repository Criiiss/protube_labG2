import { api } from '../auth/api';

// same fields as the records in AnalyticsService (backend)
export interface Totals {
  views: number;
  watchSec: number;
  impressions: number;
  clicks: number;
  likes: number;
  comments: number;
  shares: number;
  subsGained: number;
  subsLost: number;
}
export interface Day {
  day: string;
  views: number;
  watchSec: number;
  likes: number;
  comments: number;
  subsGained: number;
  subsLost: number;
}
export interface Slice {
  value: string;
  views: number;
  watchSec: number;
}
export interface VideoRef {
  id: number;
  title: string;
  durationSec: number | null;
}
export interface Period {
  from: string;
  to: string;
}
interface Report {
  period: Period;
  previousPeriod: Period | null;
  summary: Totals;
  previous: Totals | null;
  daily: Day[];
  audience: Record<string, Slice[]>;
  realtime: { hour: string; views: number }[];
}
export interface ChannelReport extends Report {
  videos: VideoRef[];
  topVideos: { id: number; title: string; views: number; watchSec: number }[];
}
export interface VideoReport extends Report {
  video: VideoRef;
  retention: { second: number; percent: number }[];
  avgViewSec: number;
  avgPercent: number;
  channel: { viewsPerVideo: number; avgViewSec: number; avgPercent: number; ctr: number };
}

const query = (from?: string, to?: string) => (from ? `?from=${from}&to=${to}` : '');

export const getChannelAnalytics = (from?: string, to?: string) =>
  api<ChannelReport>(`/analytics/channel${query(from, to)}`);

export const getVideoAnalytics = (id: number, from?: string, to?: string) =>
  api<VideoReport>(`/analytics/videos/${id}${query(from, to)}`);
