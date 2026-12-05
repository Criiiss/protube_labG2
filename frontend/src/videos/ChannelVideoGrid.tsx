import type { Video } from '../data/home';
import { VideoCard } from '../components/home/VideoCard';

interface ChannelVideoGridProps {
  videos: Video[];
  emptyTitle?: string;
  emptyDescription?: string;
  editable?: boolean;
}

export function ChannelVideoGrid({
  videos,
  emptyTitle = 'Todavía no hay vídeos publicados',
  emptyDescription = 'Los vídeos públicos de este canal aparecerán aquí.',
  editable = false,
}: ChannelVideoGridProps) {
  if (videos.length === 0) {
    return (
      <div className="profile-empty-content">
        <span className="profile-empty-icon" aria-hidden="true">
          ▶
        </span>
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="video-grid">
      {videos.map((video) => {
        const studioId = video.videoUrl?.match(/\/api\/studio\/play\/([a-f0-9-]{36})\//)?.[1];
        return (
          <div key={video.id}>
            <VideoCard
              video={video}
              onSelect={(selectedVideo) => {
                window.location.hash =
                  editable && studioId
                    ? `/watch?id=${studioId}`
                    : `/watch?video=${encodeURIComponent(selectedVideo.id)}`;
              }}
            />
            {editable && (
              <div className="channel-video-actions">
                <span>
                  {video.status === 'DRAFT'
                    ? 'Borrador'
                    : video.status === 'SCHEDULED'
                      ? 'Programado'
                      : video.visibility === 'PRIVATE'
                        ? 'Privado'
                        : video.visibility === 'UNLISTED'
                          ? 'No listado'
                          : 'Público'}
                </span>
                {studioId && (
                  <a
                    className="profile-secondary-button"
                    href={`#/studio?edit=${studioId}`}
                    aria-label={`Editar vídeo ${video.title}`}
                  >
                    Editar vídeo y estado
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
