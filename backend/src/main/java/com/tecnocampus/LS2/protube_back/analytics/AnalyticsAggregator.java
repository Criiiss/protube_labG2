package com.tecnocampus.LS2.protube_back.analytics;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

// Recalculates analytics_daily and analytics_daily_dims. First run does everything, then only the last 2 days
// (a play can still get progress updates after midnight).
@Component
@EnableScheduling
public class AnalyticsAggregator {
    private static final Logger LOG = LoggerFactory.getLogger(AnalyticsAggregator.class);
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private boolean rebuilt;

    public AnalyticsAggregator(JdbcTemplate jdbc, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
    }

    @Scheduled(fixedDelayString = "${pro_tube.analytics.aggregate-ms:300000}", initialDelay = 15000)
    public void run() {
        try {
            aggregateFrom(rebuilt ? LocalDate.now(ZoneOffset.UTC).minusDays(2) : LocalDate.of(1970, 1, 1));
            rebuilt = true;
        } catch (RuntimeException e) {
            LOG.warn("No se han podido calcular las analíticas: {}", e.getMessage());
        }
    }

    public void aggregateFrom(LocalDate from) {
        OffsetDateTime since = from.atStartOfDay().atOffset(ZoneOffset.UTC);
        tx.executeWithoutResult(status -> {
            jdbc.update("DELETE FROM analytics_daily WHERE day >= ?", from);
            jdbc.update("DELETE FROM analytics_daily_dims WHERE day >= ?", from);
            jdbc.update("""
                    INSERT INTO analytics_daily (video_id, day, views, watch_sec, impressions, clicks, likes, comments, shares, subs_gained, subs_lost)
                    SELECT video_id, day, SUM(views), SUM(watch_sec), SUM(impressions), SUM(clicks), SUM(likes), SUM(comments),
                           SUM(shares), SUM(subs_gained), SUM(subs_lost)
                    FROM (
                        SELECT video_id, (viewed_at AT TIME ZONE 'UTC')::date AS day, CASE WHEN counted THEN 1 ELSE 0 END AS views,
                               watch_sec, 0 AS impressions, 0 AS clicks, 0 AS likes, 0 AS comments, 0 AS shares, 0 AS subs_gained, 0 AS subs_lost
                        FROM video_views WHERE viewed_at >= ?
                        UNION ALL
                        SELECT video_id, (created_at AT TIME ZONE 'UTC')::date, 0, 0,
                               (type = 'impression')::int, (type = 'click')::int,
                               CASE type WHEN 'like' THEN 1 WHEN 'unlike' THEN -1 ELSE 0 END, 0,
                               (type = 'share')::int, (type = 'subscribe')::int, (type = 'unsubscribe')::int
                        FROM video_events WHERE created_at >= ?
                        UNION ALL
                        SELECT c.video_id, (c.created_at AT TIME ZONE 'UTC')::date, 0, 0, 0, 0, 0, 1, 0, 0, 0
                        FROM comments c JOIN videos v ON v.id = c.video_id
                        WHERE c.created_at >= ? AND c.author_id <> v.owner_id
                    ) raw
                    GROUP BY video_id, day""", since, since, since);
            jdbc.update("""
                    INSERT INTO analytics_daily_dims (video_id, day, dimension, value, views, watch_sec)
                    SELECT vv.video_id, (vv.viewed_at AT TIME ZONE 'UTC')::date, d.dimension, d.value,
                           SUM(CASE WHEN vv.counted THEN 1 ELSE 0 END), SUM(vv.watch_sec)
                    FROM video_views vv
                    LEFT JOIN auth_accounts a ON a.user_id = vv.user_id
                    CROSS JOIN LATERAL (SELECT date_part('year', age(vv.viewed_at, a.birth_date)) AS years) y
                    CROSS JOIN LATERAL (VALUES
                        ('country', COALESCE(vv.country, 'unknown')),
                        ('device', COALESCE(vv.device, 'unknown')),
                        ('language', COALESCE(vv.language, 'unknown')),
                        ('source', COALESCE(vv.source, 'other')),
                        ('query', vv.search_query),
                        ('viewer', CASE WHEN vv.returning_viewer THEN 'returning' ELSE 'new' END),
                        ('age', CASE WHEN y.years IS NULL THEN 'unknown' WHEN y.years < 18 THEN '13-17'
                                     WHEN y.years < 25 THEN '18-24' WHEN y.years < 35 THEN '25-34' WHEN y.years < 45 THEN '35-44'
                                     WHEN y.years < 55 THEN '45-54' WHEN y.years < 65 THEN '55-64' ELSE '65+' END)
                    ) AS d(dimension, value)
                    WHERE vv.viewed_at >= ? AND d.value IS NOT NULL
                    GROUP BY 1, 2, 3, 4""", since);
        });
    }
}
