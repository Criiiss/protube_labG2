package com.tecnocampus.LS2.protube_back.analytics;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// Analytics queries. Everything is filtered by owner_id so you only see your own videos.
@Service
public class AnalyticsService {
    public record Totals(long views, double watchSec, long impressions, long clicks, long likes, long comments,
                         long shares, long subsGained, long subsLost) {}
    public record Day(LocalDate day, long views, double watchSec, long likes, long comments, long subsGained, long subsLost) {}
    public record Slice(String value, long views, double watchSec) {}
    public record VideoRef(long id, String title, Double durationSec) {}
    public record TopVideo(long id, String title, long views, double watchSec) {}
    public record Hour(Instant hour, long views) {}
    public record Point(double second, double percent) {}
    public record Averages(double viewsPerVideo, double avgViewSec, double avgPercent, double ctr) {}
    public record Period(LocalDate from, LocalDate to) {}
    public record ChannelReport(Period period, Period previousPeriod, List<VideoRef> videos, Totals summary, Totals previous,
                               List<Day> daily, List<TopVideo> topVideos, Map<String, List<Slice>> audience, List<Hour> realtime) {}
    public record VideoReport(Period period, Period previousPeriod, VideoRef video, Totals summary, Totals previous,
                              List<Day> daily, Map<String, List<Slice>> audience, List<Hour> realtime, List<Point> retention,
                              double avgViewSec, double avgPercent, Averages channel) {}

    // join with the owner's videos, last 2 params = video id or null for the whole channel
    private static final String SCOPE = "JOIN videos v ON v.id = d.video_id AND v.owner_id = ? AND (?::bigint IS NULL OR d.video_id = ?)";
    private final JdbcTemplate jdbc;

    public AnalyticsService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public ChannelReport channel(long owner, LocalDate from, LocalDate to) {
        Period period = period(owner, from, to);
        Period previous = from == null ? null : previous(period);
        List<VideoRef> videos = jdbc.query("SELECT id, title, duration_sec FROM videos WHERE owner_id = ? ORDER BY created_at DESC",
                (rs, i) -> videoRef(rs), owner);
        List<TopVideo> top = jdbc.query("""
                SELECT v.id, v.title, SUM(d.views) AS views, SUM(d.watch_sec) AS watch_sec FROM analytics_daily d %s
                WHERE d.day BETWEEN ? AND ? GROUP BY v.id, v.title HAVING SUM(d.views) > 0 OR SUM(d.watch_sec) > 0
                ORDER BY views DESC, watch_sec DESC LIMIT 10""".formatted(SCOPE),
                (rs, i) -> new TopVideo(rs.getLong("id"), rs.getString("title"), rs.getLong("views"), rs.getDouble("watch_sec")),
                owner, null, null, period.from(), period.to());
        return new ChannelReport(period, previous, videos, totals(owner, null, period),
                previous == null ? null : totals(owner, null, previous), daily(owner, null, period), top,
                audience(owner, null, period), realtime(owner, null));
    }

    public VideoReport video(long owner, long videoId, LocalDate from, LocalDate to) {
        VideoRef video = jdbc.query("SELECT id, title, duration_sec FROM videos WHERE id = ? AND owner_id = ?",
                rs -> rs.next() ? videoRef(rs) : null, videoId, owner);
        if (video == null) throw new AuthFailure(404, "No hay analíticas de ese vídeo.");
        Period period = period(owner, from, to);
        Period previous = from == null ? null : previous(period);
        Totals summary = totals(owner, videoId, period);
        Totals channel = totals(owner, null, period);
        long videoCount = jdbc.queryForObject("SELECT COUNT(*) FROM videos WHERE owner_id = ?", Long.class, owner);
        return new VideoReport(period, previous, video, summary, previous == null ? null : totals(owner, videoId, previous),
                daily(owner, videoId, period), audience(owner, videoId, period), realtime(owner, videoId),
                retention(video, period), perView(summary), avgPercent(owner, videoId, period),
                new Averages((double) channel.views() / Math.max(videoCount, 1), perView(channel),
                        avgPercent(owner, null, period), ctr(channel)));
    }

    // no "from" = all time, starting at the first video of the channel
    private Period period(long owner, LocalDate from, LocalDate to) {
        LocalDate end = to == null ? LocalDate.now(ZoneOffset.UTC) : to;
        LocalDate start = from != null ? from : jdbc.queryForObject("""
                SELECT LEAST((SELECT MIN(d.day) FROM analytics_daily d JOIN videos v ON v.id = d.video_id WHERE v.owner_id = ?),
                             (SELECT MIN(created_at AT TIME ZONE 'UTC')::date FROM videos WHERE owner_id = ?))""",
                LocalDate.class, owner, owner);
        if (start == null || start.isAfter(end)) start = end;
        if (ChronoUnit.DAYS.between(start, end) > 3660) throw new AuthFailure(400, "El periodo no puede superar los 10 años.");
        return new Period(start, end);
    }

    private static Period previous(Period period) {
        long days = ChronoUnit.DAYS.between(period.from(), period.to()) + 1;
        return new Period(period.from().minusDays(days), period.from().minusDays(1));
    }

    private Totals totals(long owner, Long videoId, Period period) {
        return jdbc.queryForObject("""
                SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(watch_sec), 0) AS watch_sec,
                       COALESCE(SUM(impressions), 0) AS impressions, COALESCE(SUM(clicks), 0) AS clicks,
                       COALESCE(SUM(likes), 0) AS likes, COALESCE(SUM(comments), 0) AS comments, COALESCE(SUM(shares), 0) AS shares,
                       COALESCE(SUM(subs_gained), 0) AS subs_gained, COALESCE(SUM(subs_lost), 0) AS subs_lost
                FROM analytics_daily d %s WHERE d.day BETWEEN ? AND ?""".formatted(SCOPE),
                (rs, i) -> new Totals(rs.getLong("views"), rs.getDouble("watch_sec"), rs.getLong("impressions"), rs.getLong("clicks"),
                        rs.getLong("likes"), rs.getLong("comments"), rs.getLong("shares"), rs.getLong("subs_gained"), rs.getLong("subs_lost")),
                owner, videoId, videoId, period.from(), period.to());
    }

    private List<Day> daily(long owner, Long videoId, Period period) {
        return jdbc.query("""
                SELECT g.day::date AS day, COALESCE(SUM(d.views), 0) AS views, COALESCE(SUM(d.watch_sec), 0) AS watch_sec,
                       COALESCE(SUM(d.likes), 0) AS likes, COALESCE(SUM(d.comments), 0) AS comments,
                       COALESCE(SUM(d.subs_gained), 0) AS subs_gained, COALESCE(SUM(d.subs_lost), 0) AS subs_lost
                FROM generate_series(?::date, ?::date, INTERVAL '1 day') g(day)
                LEFT JOIN (analytics_daily d %s) ON d.day = g.day::date
                GROUP BY g.day ORDER BY g.day""".formatted(SCOPE),
                (rs, i) -> new Day(rs.getObject("day", LocalDate.class), rs.getLong("views"), rs.getDouble("watch_sec"),
                        rs.getLong("likes"), rs.getLong("comments"), rs.getLong("subs_gained"), rs.getLong("subs_lost")),
                period.from(), period.to(), owner, videoId, videoId);
    }

    // top 10 of each dimension
    private Map<String, List<Slice>> audience(long owner, Long videoId, Period period) {
        Map<String, List<Slice>> audience = new LinkedHashMap<>();
        for (String dimension : List.of("country", "device", "language", "source", "query", "viewer", "age")) audience.put(dimension, new java.util.ArrayList<>());
        jdbc.query("""
                SELECT dimension, value, views, watch_sec FROM (
                    SELECT d.dimension, d.value, SUM(d.views) AS views, SUM(d.watch_sec) AS watch_sec,
                           ROW_NUMBER() OVER (PARTITION BY d.dimension ORDER BY SUM(d.views) DESC, SUM(d.watch_sec) DESC) AS rank
                    FROM analytics_daily_dims d %s WHERE d.day BETWEEN ? AND ? GROUP BY d.dimension, d.value
                ) ranked WHERE rank <= 10 ORDER BY dimension, rank""".formatted(SCOPE),
                (ResultSet rs) -> { audience.get(rs.getString("dimension"))
                        .add(new Slice(rs.getString("value"), rs.getLong("views"), rs.getDouble("watch_sec"))); },
                owner, videoId, videoId, period.from(), period.to());
        return audience;
    }

    // last 48h by hour, read from video_views because the daily tables are a few minutes behind
    private List<Hour> realtime(long owner, Long videoId) {
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.HOURS);
        return jdbc.query("""
                SELECT g.hour, COUNT(d.id) AS views
                FROM generate_series(?::timestamptz, ?::timestamptz, INTERVAL '1 hour') g(hour)
                LEFT JOIN (video_views d %s) ON d.counted AND date_trunc('hour', d.viewed_at) = g.hour
                GROUP BY g.hour ORDER BY g.hour""".formatted(SCOPE),
                (rs, i) -> new Hour(rs.getObject("hour", OffsetDateTime.class).toInstant(), rs.getLong("views")),
                now.minusHours(47), now, owner, videoId, videoId);
    }

    // % of plays that got to each 5% of the video
    private List<Point> retention(VideoRef video, Period period) {
        if (video.durationSec() == null || video.durationSec() <= 0) return List.of();
        return jdbc.query("""
                SELECT p.pct, CASE WHEN COUNT(vv.id) = 0 THEN 0
                                   ELSE 100.0 * COUNT(vv.id) FILTER (WHERE vv.max_position_sec >= p.pct * ? / 100) / COUNT(vv.id) END AS percent
                FROM generate_series(0, 100, 5) p(pct)
                LEFT JOIN video_views vv ON vv.video_id = ? AND vv.viewed_at >= ? AND vv.viewed_at < ?
                GROUP BY p.pct ORDER BY p.pct""",
                (rs, i) -> new Point(rs.getInt("pct") * video.durationSec() / 100, rs.getDouble("percent")),
                video.durationSec(), video.id(), start(period.from()), start(period.to().plusDays(1)));
    }

    private double avgPercent(long owner, Long videoId, Period period) {
        Double value = jdbc.queryForObject("""
                SELECT AVG(LEAST(d.max_position_sec / v.duration_sec, 1)) * 100 FROM video_views d %s
                WHERE v.duration_sec > 0 AND d.viewed_at >= ? AND d.viewed_at < ?""".formatted(SCOPE),
                Double.class, owner, videoId, videoId, start(period.from()), start(period.to().plusDays(1)));
        return value == null ? 0 : value;
    }

    private static double perView(Totals totals) { return totals.views() == 0 ? 0 : totals.watchSec() / totals.views(); }

    private static double ctr(Totals totals) { return totals.impressions() == 0 ? 0 : 100.0 * totals.clicks() / totals.impressions(); }

    private static OffsetDateTime start(LocalDate day) { return day.atStartOfDay().atOffset(ZoneOffset.UTC); }

    private static VideoRef videoRef(ResultSet rs) throws SQLException {
        return new VideoRef(rs.getLong("id"), rs.getString("title"), rs.getObject("duration_sec") == null ? null : rs.getDouble("duration_sec"));
    }
}
