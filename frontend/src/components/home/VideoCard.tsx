import type { Video } from '../../data/home';
import { Icon } from './Icon';
import { useEffect, useState } from 'react';
import { getEnv } from '../../utils/Env';
import { formatVideoDate } from '../../utils/formatDate';
import { impression } from '../../analytics/track';

export type VideoAction = 'saved' | 'later' | 'liked' | 'hidden' | 'share' | 'subscriptions' | 'playlist';
export function VideoCard({
  video,
  onSelect,
  onAction,
  selectedActions = [],
}: {
  video: Video;
  onSelect: (video: Video) => void;
  onAction?: (action: VideoAction, video: Video) => void;
  selectedActions?: string[];
}) {
  const [menu, setMenu] = useState(false);
  useEffect(() => impression(video.id), [video.id]);
  return (
    <article className="video-card">
      <button className="video-cover" onClick={() => onSelect(video)} aria-label={`Ver ${video.title}`}>
        <img
          src={
            video.thumbnail.startsWith('/api/studio/')
              ? getEnv().API_BASE_URL.replace(/\/api$/, '') + video.thumbnail
              : video.thumbnail
          }
          alt=""
          loading="lazy"
        />
        <span className="cover-play">
          <Icon name="play" />
        </span>
        <span className="duration">{video.duration}</span>
      </button>
      <div className="video-info">
        <span className="channel-avatar">{video.channel[0]}</span>
        <div>
          <button className="video-title" onClick={() => onSelect(video)}>
            {video.title}
          </button>
          <a className="video-channel" href={`#/profile-public?username=${encodeURIComponent(video.channel)}`}>
            {video.channel}
          </a>
          <p>
            {video.views} · {formatVideoDate(video)}
          </p>
        </div>
        {onAction && (
          <div className="video-menu">
            <button
              className="more-button"
              aria-label={`Opciones de ${video.title}`}
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              ⋮
            </button>
            {menu && (
              <>
                <button className="menu-backdrop" aria-label="Cerrar opciones" onClick={() => setMenu(false)} />
                <div className="dropdown-panel">
                  {(
                    [
                      ['saved', 'Guardar en biblioteca'],
                      ['playlist', 'Guardar en playlist'],
                      ['later', 'Ver más tarde'],
                      ['liked', 'Me gusta'],
                      ['share', 'Compartir'],
                      ['hidden', 'No me interesa'],
                      [
                        'subscriptions',
                        `${selectedActions.includes('subscriptions') ? 'Cancelar suscripción a' : 'Suscribirse a'} ${video.channel}`,
                      ],
                    ] as [VideoAction, string][]
                  ).map(([action, label]) => (
                    <button
                      key={action}
                      onClick={() => {
                        onAction(action, video);
                        setMenu(false);
                      }}
                    >
                      {selectedActions.includes(action) ? '✓ ' : ''}
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
