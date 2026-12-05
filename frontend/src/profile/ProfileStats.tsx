import type { ProfileStats as ProfileStatsData } from './types';
import { ChannelSubscription } from '../subscriptions/ChannelSubscription';

interface ProfileStatsProps {
  stats: ProfileStatsData;
  subscriberChannel?: string;
}
const formatCount = (value: number): string =>
  new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

function ProfileStats({ stats, subscriberChannel }: ProfileStatsProps) {
  return (
    <section className="profile-stats" aria-label="Estadísticas del canal">
      {subscriberChannel ? (
        <ChannelSubscription username={subscriberChannel} />
      ) : (
        <div className="profile-stat">
          <strong>{formatCount(stats.subscriptionsCount)}</strong>
          <span>suscriptores</span>
        </div>
      )}
      <div className="profile-stat">
        <strong>{formatCount(stats.videosCount)}</strong>
        <span>vídeos</span>
      </div>
    </section>
  );
}
export default ProfileStats;
