package com.tecnocampus.LS2.protube_back.analytics;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

// Saves what the browser sends (only if the user accepted the cookies banner).
// viewer_key is a random uuid from localStorage, we never store the IP.
@Service
public class AnalyticsTracker {
    public record Play(Long videoId, String viewerKey, String source, String query, String language) {}
    public record Progress(Long playId, String viewerKey, double position, double watched) {}
    public record Events(String type, List<Long> videoIds, String viewerKey) {}

    static final Set<String> SOURCES = Set.of("home", "search", "external", "subscriptions", "recommended", "playlists", "channel", "direct", "other");
    static final Set<String> EVENTS = Set.of("impression", "click", "like", "unlike", "subscribe", "unsubscribe", "share");
    private static final Pattern KEY = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Pattern LANGUAGE = Pattern.compile("([a-z]{2})(?:-([A-Z]{2}))?.*");

    private final JdbcTemplate jdbc;

    public AnalyticsTracker(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    // returns null if we don't record it (owner watching his own video or video doesn't exist)
    public Long play(Play play, Long userId, String userAgent, String countryHeader) {
        String key = key(play.viewerKey());
        Long owner = play.videoId() == null ? null
                : jdbc.query("SELECT owner_id FROM videos WHERE id = ?", rs -> rs.next() ? rs.getLong(1) : null, play.videoId());
        if (owner == null || owner.equals(userId)) return null;
        var language = LANGUAGE.matcher(play.language() == null ? "" : play.language().trim());
        boolean known = language.matches();
        String source = play.source() != null && SOURCES.contains(play.source()) ? play.source() : "other";
        String query = "search".equals(source) && play.query() != null && !play.query().isBlank()
                ? truncate(play.query().trim().toLowerCase(Locale.ROOT), 100) : null;
        boolean returning = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM video_views vv JOIN videos v ON v.id = vv.video_id
                               WHERE vv.viewer_key = ? AND v.owner_id = ?)""", Boolean.class, key, owner));
        return jdbc.queryForObject("""
                INSERT INTO video_views (video_id, user_id, viewer_key, country, device, language, source, search_query, returning_viewer)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id""", Long.class,
                play.videoId(), userId, key, country(countryHeader, known ? language.group(2) : null),
                device(userAgent), known ? language.group(1) : null, source, query, returning);
    }

    // watched time can't be more than the real time since play (fake views).
    // It counts as a view after 30s (or half the video if shorter), once, and not if the same browser
    // already had a view of that video in the last 30 min.
    public void progress(Progress progress) {
        String key = key(progress.viewerKey());
        int updated = jdbc.update("""
                UPDATE video_views vv SET
                    watch_sec = GREATEST(vv.watch_sec, LEAST(?, EXTRACT(EPOCH FROM now() - vv.viewed_at) + 5, 86400)),
                    max_position_sec = GREATEST(vv.max_position_sec, LEAST(?, COALESCE(v.duration_sec, 86400)))
                FROM videos v WHERE v.id = vv.video_id AND vv.id = ? AND vv.viewer_key = ?""",
                Math.max(0, progress.watched()), Math.max(0, progress.position()), progress.playId(), key);
        if (updated == 0) return;
        List<Long> counted = jdbc.queryForList("""
                UPDATE video_views vv SET counted = TRUE FROM videos v
                WHERE v.id = vv.video_id AND vv.id = ? AND NOT vv.counted
                  AND vv.watch_sec >= LEAST(30, COALESCE(v.duration_sec, 60) / 2)
                  AND NOT EXISTS (SELECT 1 FROM video_views o
                                  WHERE o.viewer_key = vv.viewer_key AND o.video_id = vv.video_id AND o.counted
                                    AND o.id <> vv.id AND o.viewed_at > vv.viewed_at - INTERVAL '30 minutes')
                RETURNING vv.video_id""", Long.class, progress.playId());
        counted.forEach(videoId -> jdbc.update("UPDATE videos SET view_count = view_count + 1 WHERE id = ?", videoId));
    }

    // impressions, clicks, likes, subs, shares (the owner's own ones are ignored)
    public void events(Events events, Long userId) {
        if (events.type() == null || !EVENTS.contains(events.type()) || events.videoIds() == null || events.videoIds().size() > 100)
            throw new AuthFailure(400, "Evento de analíticas no válido.");
        String key = key(events.viewerKey());
        jdbc.batchUpdate("""
                INSERT INTO video_events (video_id, type, viewer_key)
                SELECT id, ?, ? FROM videos WHERE id = ? AND owner_id IS DISTINCT FROM ?""",
                events.videoIds().stream().distinct().map(id -> new Object[] { events.type(), key, id, userId }).toList());
    }

    static String device(String userAgent) {
        String ua = userAgent == null ? "" : userAgent;
        if (ua.matches("(?i).*(ipad|tablet|kindle|silk|android(?!.*mobile)).*")) return "tablet";
        if (ua.matches("(?i).*(mobi|iphone|ipod|android).*")) return "mobile";
        return "desktop";
    }

    // TODO: we don't have a GeoIP db, so we use the CF-IPCountry header (Cloudflare) or the language region (es-ES -> ES)
    static String country(String header, String languageRegion) {
        if (header != null && header.matches("[A-Za-z]{2}") && !header.equalsIgnoreCase("XX")) return header.toUpperCase(Locale.ROOT);
        return languageRegion;
    }

    private static String key(String viewerKey) {
        if (viewerKey == null || !KEY.matcher(viewerKey).matches()) throw new AuthFailure(400, "Evento de analíticas no válido.");
        return viewerKey;
    }

    private static String truncate(String value, int max) { return value.length() <= max ? value : value.substring(0, max); }
}
