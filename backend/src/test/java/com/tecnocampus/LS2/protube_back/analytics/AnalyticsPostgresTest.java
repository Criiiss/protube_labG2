package com.tecnocampus.LS2.protube_back.analytics;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// Uses the real migrations on Postgres 16
@Testcontainers
class AnalyticsPostgresTest {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");
    static JdbcTemplate jdbc;
    static AnalyticsTracker tracker;
    static AnalyticsAggregator aggregator;
    static AnalyticsService service;
    static long owner, viewer, other, video, video2;
    static final String KEY = "11111111-2222-3333-4444-555555555555";
    static final String KEY2 = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    static final String MOBILE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148";

    @BeforeAll
    static void migrate() {
        Flyway.configure().dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration").load().migrate();
        var dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        tracker = new AnalyticsTracker(jdbc);
        aggregator = new AnalyticsAggregator(jdbc, new DataSourceTransactionManager(dataSource));
        service = new AnalyticsService(jdbc);
        owner = user("creator");
        viewer = user("fan");
        other = user("stranger");
        jdbc.update("INSERT INTO auth_accounts (user_id, birth_date, terms_accepted_at) VALUES (?, ?, now())",
                viewer, LocalDate.now().minusYears(20));
        video = jdbc.queryForObject("INSERT INTO videos (owner_id, title, file_name, duration_sec) VALUES (?, 'Uno', 'a.mp4', 100) RETURNING id", Long.class, owner);
        video2 = jdbc.queryForObject("INSERT INTO videos (owner_id, title, file_name, duration_sec) VALUES (?, 'Dos', 'b.mp4', 10) RETURNING id", Long.class, owner);
    }

    static long user(String name) {
        return jdbc.queryForObject("INSERT INTO users (username, auth_provider) VALUES (?, 'IMPORTED') RETURNING id", Long.class, name);
    }

    static void backdate(long playId, int seconds) {
        jdbc.update("UPDATE video_views SET viewed_at = now() - make_interval(secs => ?) WHERE id = ?", seconds, playId);
    }

    @Test void tracksAggregatesAndReportsOnlyToTheOwner() {
        // the owner watching their own video is not recorded
        assertThat(tracker.play(new AnalyticsTracker.Play(video, KEY, "home", null, "es-ES"), owner, MOBILE, null)).isNull();

        // can't say 80s watched if only a few seconds passed
        long play = tracker.play(new AnalyticsTracker.Play(video, KEY, "search", "  Jazz ", "es-ES"), viewer, MOBILE, null);
        tracker.progress(new AnalyticsTracker.Progress(play, KEY, 80, 80));
        assertThat(jdbc.queryForObject("SELECT counted FROM video_views WHERE id = ?", Boolean.class, play)).isFalse();

        // after 40s it's a view (only one)
        backdate(play, 40);
        tracker.progress(new AnalyticsTracker.Progress(play, KEY, 40, 40));
        tracker.progress(new AnalyticsTracker.Progress(play, KEY, 50, 45));
        assertThat(jdbc.queryForObject("SELECT view_count FROM videos WHERE id = ?", Long.class, video)).isEqualTo(1);

        // same browser again before 30 min: watch time yes, view no
        long again = tracker.play(new AnalyticsTracker.Play(video, KEY, "home", null, "es-ES"), viewer, MOBILE, null);
        backdate(again, 60);
        tracker.progress(new AnalyticsTracker.Progress(again, KEY, 100, 60));
        assertThat(jdbc.queryForObject("SELECT view_count FROM videos WHERE id = ?", Long.class, video)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT returning_viewer FROM video_views WHERE id = ?", Boolean.class, again)).isTrue();

        // wrong key -> ignored
        tracker.progress(new AnalyticsTracker.Progress(again, KEY2, 100, 100));

        // guest on desktop, short video so 5s is enough
        long anon = tracker.play(new AnalyticsTracker.Play(video2, KEY2, "nope", "ignored", "fr"), null, "Mozilla/5.0 (Windows NT 10.0)", "DE");
        backdate(anon, 10);
        tracker.progress(new AnalyticsTracker.Progress(anon, KEY2, 6, 6));

        tracker.events(new AnalyticsTracker.Events("impression", List.of(video, video, video2), KEY2), null);
        tracker.events(new AnalyticsTracker.Events("click", List.of(video), KEY2), null);
        tracker.events(new AnalyticsTracker.Events("like", List.of(video), KEY2), null);
        tracker.events(new AnalyticsTracker.Events("subscribe", List.of(video), KEY2), null);
        tracker.events(new AnalyticsTracker.Events("like", List.of(video), KEY), owner); // owner: ignored
        jdbc.update("INSERT INTO comments (video_id, author_id, content) VALUES (?, ?, 'hola'), (?, ?, 'mío')", video, viewer, video, owner);
        assertThatThrownBy(() -> tracker.events(new AnalyticsTracker.Events("hack", List.of(video), KEY), null)).isInstanceOf(AuthFailure.class);
        assertThatThrownBy(() -> tracker.play(new AnalyticsTracker.Play(video, "not-a-key", null, null, null), null, null, null)).isInstanceOf(AuthFailure.class);

        aggregator.aggregateFrom(LocalDate.of(1970, 1, 1));
        aggregator.aggregateFrom(LocalDate.now(ZoneOffset.UTC).minusDays(2)); // running it again shouldn't duplicate

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        var report = service.channel(owner, today.minusDays(6), today);
        assertThat(report.summary().views()).isEqualTo(2);
        assertThat(report.summary().watchSec()).isEqualTo(45 + 60 + 6);
        assertThat(report.summary().impressions()).isEqualTo(2);
        assertThat(report.summary()).extracting("clicks", "likes", "comments", "subsGained").containsExactly(1L, 1L, 1L, 1L);
        assertThat(report.previous().views()).isZero();
        assertThat(report.previousPeriod().to()).isEqualTo(today.minusDays(7));
        assertThat(report.daily()).hasSize(7);
        assertThat(report.daily().get(6).views()).isEqualTo(2);
        assertThat(report.topVideos()).extracting("title").containsExactly("Uno", "Dos");
        assertThat(report.audience().get("device")).extracting("value").containsExactlyInAnyOrder("mobile", "desktop");
        assertThat(report.audience().get("country")).extracting("value").contains("ES", "DE");
        assertThat(report.audience().get("query")).extracting("value").containsExactly("jazz");
        assertThat(report.audience().get("source")).extracting("value").contains("search", "home", "other");
        assertThat(report.audience().get("age")).extracting("value").contains("18-24", "unknown");
        assertThat(report.audience().get("viewer")).extracting("value").contains("new", "returning");
        assertThat(report.realtime()).hasSize(48);
        assertThat(report.realtime().stream().mapToLong(AnalyticsService.Hour::views).sum()).isEqualTo(2);

        var all = service.channel(owner, null, null);
        assertThat(all.previous()).isNull();
        assertThat(all.summary().views()).isEqualTo(2);

        var single = service.video(owner, video, today.minusDays(27), today);
        assertThat(single.summary().views()).isEqualTo(1);
        assertThat(single.avgViewSec()).isEqualTo(105);
        assertThat(single.retention()).hasSize(21);
        assertThat(single.retention().get(0).percent()).isEqualTo(100);
        assertThat(single.retention().get(20).percent()).isEqualTo(50); // 1 of the 2 plays got to the end
        assertThat(single.avgPercent()).isEqualTo(90); // (80 + 100) / 2 of 100 s
        assertThat(single.channel().ctr()).isEqualTo(50);
        assertThat(single.channel().viewsPerVideo()).isEqualTo(1);

        // other users can't see them
        assertThatThrownBy(() -> service.video(other, video, null, null)).isInstanceOf(AuthFailure.class);
        assertThat(service.channel(other, null, null).summary().views()).isZero();
        assertThatThrownBy(() -> service.channel(owner, LocalDate.of(1900, 1, 1), today)).isInstanceOf(AuthFailure.class);
    }

    @Test void detectsDevicesAndCountries() {
        assertThat(AnalyticsTracker.device("Mozilla/5.0 (iPad; CPU OS 17_0)")).isEqualTo("tablet");
        assertThat(AnalyticsTracker.device("Mozilla/5.0 (Linux; Android 14; SM-X200)")).isEqualTo("tablet");
        assertThat(AnalyticsTracker.device("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile")).isEqualTo("mobile");
        assertThat(AnalyticsTracker.device(null)).isEqualTo("desktop");
        assertThat(AnalyticsTracker.country("fr", "ES")).isEqualTo("FR");
        assertThat(AnalyticsTracker.country("XX", "ES")).isEqualTo("ES");
        assertThat(AnalyticsTracker.country(null, null)).isNull();
    }
}
