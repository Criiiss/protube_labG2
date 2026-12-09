-- =====================================================================
-- V7: analíticas (Epic 7)
-- video_views y video_events guardan lo que manda el navegador,
-- analytics_daily* son los totales por día que calcula AnalyticsAggregator.
-- No se guarda la IP, viewer_key es un uuid aleatorio del navegador.
-- =====================================================================

-- Ahora cada fila es una reproducción: se crea al dar a play y se va
-- actualizando. counted = TRUE cuando ya cuenta como vista (30 s o la mitad).
ALTER TABLE video_views
    ADD COLUMN viewer_key        VARCHAR(36),
    ADD COLUMN country           VARCHAR(2),
    ADD COLUMN device            VARCHAR(10),
    ADD COLUMN language          VARCHAR(10),
    ADD COLUMN source            VARCHAR(20),
    ADD COLUMN search_query      VARCHAR(100),
    ADD COLUMN returning_viewer  BOOLEAN       NOT NULL DEFAULT FALSE,
    ADD COLUMN watch_sec         NUMERIC(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN max_position_sec  NUMERIC(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN counted           BOOLEAN       NOT NULL DEFAULT FALSE,
    ADD CONSTRAINT chk_video_views_device CHECK (device IN ('mobile', 'desktop', 'tablet')),
    ADD CONSTRAINT chk_video_views_source CHECK (source IN
        ('home', 'search', 'external', 'subscriptions', 'recommended', 'playlists', 'channel', 'direct', 'other')),
    ADD CONSTRAINT chk_video_views_watch_positive CHECK (watch_sec >= 0 AND max_position_sec >= 0);

-- para no contar dos veces la vista del mismo navegador
CREATE INDEX ix_video_views_viewer ON video_views (viewer_key, video_id, viewed_at);

-- likes, suscripciones, etc. (con el vídeo desde donde se hicieron)
CREATE TABLE video_events (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    video_id    BIGINT      NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    type        VARCHAR(20) NOT NULL,
    viewer_key  VARCHAR(36),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_video_events_type CHECK (type IN
        ('impression', 'click', 'like', 'unlike', 'subscribe', 'unsubscribe', 'share'))
);

CREATE INDEX ix_video_events_video_date ON video_events (video_id, created_at);

-- Totales por vídeo y día (UTC). Se pueden borrar, el agregador los vuelve a calcular.
-- likes = likes - quitados, puede salir negativo.
CREATE TABLE analytics_daily (
    video_id     BIGINT        NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    day          DATE          NOT NULL,
    views        BIGINT        NOT NULL DEFAULT 0,
    watch_sec    NUMERIC(14,2) NOT NULL DEFAULT 0,
    impressions  BIGINT        NOT NULL DEFAULT 0,
    clicks       BIGINT        NOT NULL DEFAULT 0,
    likes        BIGINT        NOT NULL DEFAULT 0,
    comments     BIGINT        NOT NULL DEFAULT 0,
    shares       BIGINT        NOT NULL DEFAULT 0,
    subs_gained  BIGINT        NOT NULL DEFAULT 0,
    subs_lost    BIGINT        NOT NULL DEFAULT 0,
    PRIMARY KEY (video_id, day)
);

CREATE INDEX ix_analytics_daily_day ON analytics_daily (day);

-- Vistas por país, dispositivo, idioma, origen, búsqueda, nuevo/recurrente y edad.
CREATE TABLE analytics_daily_dims (
    video_id   BIGINT        NOT NULL REFERENCES videos (id) ON DELETE CASCADE,
    day        DATE          NOT NULL,
    dimension  VARCHAR(20)   NOT NULL,
    value      VARCHAR(100)  NOT NULL,
    views      BIGINT        NOT NULL DEFAULT 0,
    watch_sec  NUMERIC(14,2) NOT NULL DEFAULT 0,
    PRIMARY KEY (video_id, day, dimension, value),
    CONSTRAINT chk_analytics_dims_dimension CHECK (dimension IN
        ('country', 'device', 'language', 'source', 'query', 'viewer', 'age'))
);
