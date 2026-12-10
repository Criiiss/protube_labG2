package com.tecnocampus.LS2.protube_back.studio;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.time.Instant;
import java.util.List;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;

/** Executes the publisher's UPDATE queries against a real H2 database, independently of Docker. */
class StudioPublicationDatabaseTest {
    JdbcTemplate jdbc;
    StudioPublisher publisher;
    StudioVideo video;
    final Instant now = Instant.parse("2030-01-01T00:00:00Z");

    @BeforeEach void setup() throws Exception {
        jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:studioPublication;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""));
        jdbc.execute("DROP ALL OBJECTS");
        jdbc.execute("""
                CREATE TABLE videos (id BIGINT PRIMARY KEY, owner_id BIGINT DEFAULT 1, title VARCHAR(100), description VARCHAR(5000),
                    thumbnail_name VARCHAR(255), duration_sec DOUBLE PRECISION, visibility VARCHAR(20), status VARCHAR(20),
                    publish_at TIMESTAMP WITH TIME ZONE, age_restricted BOOLEAN, comments_allowed BOOLEAN,
                    language VARCHAR(10), updated_at TIMESTAMP WITH TIME ZONE)
                """);
        jdbc.execute("CREATE TABLE video_tags (video_id BIGINT REFERENCES videos(id) ON DELETE CASCADE, tag_id BIGINT)");
        jdbc.execute("CREATE TABLE video_categories (video_id BIGINT REFERENCES videos(id) ON DELETE CASCADE, category_id BIGINT)");
        jdbc.update("INSERT INTO videos (id, status, visibility) VALUES (42, 'PUBLISHED', 'PUBLIC')");
        publisher = new StudioPublisher(jdbc);
        video = video(metadata()); video.videoId = 42L; video.status = StudioVideo.Status.READY;
    }

    long feedCount() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM videos WHERE status = 'PUBLISHED' AND visibility = 'PUBLIC'", Long.class);
    }
    @Test void deletingThePublishedRowRemovesAssociationsWithoutDeletingOtherOwnersVideos() {
        jdbc.execute("CREATE TABLE comments (id BIGINT, video_id BIGINT REFERENCES videos(id) ON DELETE CASCADE)");
        jdbc.update("INSERT INTO comments VALUES (1, 42)");
        jdbc.update("INSERT INTO video_tags VALUES (42, 1)");
        publisher.remove(42L, 2L);
        assertEquals(1, feedCount());
        publisher.remove(42L, 1L);
        assertEquals(0, feedCount());
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM comments", Integer.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM video_tags", Integer.class));
    }

    @Test void scheduledVideoStaysOutOfTheFeedUntilItsExactPublicationTime() {
        var scheduled = metadata("visibility", "PUBLIC", "publishAt", now.plusSeconds(60), "category", "all", "tags", List.of()).validated();
        publisher.sync(video, scheduled, now);
        assertEquals("SCHEDULED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 42", String.class));
        assertEquals(0, feedCount());
        assertEquals(0, publisher.publishDue(now.plusSeconds(59)));
        assertEquals(1, publisher.publishDue(now.plusSeconds(60)));
        assertEquals("PUBLISHED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 42", String.class));
        assertEquals("PUBLIC", jdbc.queryForObject("SELECT visibility FROM videos WHERE id = 42", String.class));
        assertEquals(1, feedCount());
        assertEquals(0, publisher.publishDue(now.plusSeconds(61)));
    }

    @Test void draftRemainsPrivateAndEditableUntilItsOwnerPublishesIt() {
        var draft = metadata("draft", true, "visibility", "PUBLIC", "description", "Saved work", "category", "all", "tags", List.of()).validated();
        publisher.sync(video, draft, now);
        assertEquals("DRAFT", jdbc.queryForObject("SELECT status FROM videos WHERE id = 42", String.class));
        assertEquals("PRIVATE", jdbc.queryForObject("SELECT visibility FROM videos WHERE id = 42", String.class));
        assertEquals("Saved work", jdbc.queryForObject("SELECT description FROM videos WHERE id = 42", String.class));
        assertEquals(0, publisher.publishDue(now.plusSeconds(86400)));
        assertEquals(0, feedCount());
        publisher.sync(video, metadata("title", "Finished title", "visibility", "PUBLIC", "category", "all", "tags", List.of()).validated(), now);
        assertEquals("Finished title", jdbc.queryForObject("SELECT title FROM videos WHERE id = 42", String.class));
        assertEquals(1, feedCount());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM videos", Integer.class));
        assertEquals(42L, video.videoId);
    }

    @Test void ownerOnlyVideosAreArchivedAndCanBeChangedToLinkOnlyWithoutEnteringTheFeed() {
        publisher.sync(video, metadata("visibility", "PRIVATE", "tags", List.of(), "category", "all").validated(), now);
        assertEquals("ARCHIVED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 42", String.class));
        assertEquals("PRIVATE", jdbc.queryForObject("SELECT visibility FROM videos WHERE id = 42", String.class));
        assertEquals(0, feedCount());
        publisher.sync(video, metadata("visibility", "UNLISTED", "tags", List.of(), "category", "all").validated(), now);
        assertEquals("PUBLISHED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 42", String.class));
        assertEquals("UNLISTED", jdbc.queryForObject("SELECT visibility FROM videos WHERE id = 42", String.class));
        assertEquals(0, feedCount());
    }

    @Test void migrationArchivesExistingOwnerOnlyVideosWithoutChangingLinkAccessDraftsOrSchedules() {
        jdbc.update("INSERT INTO videos (id, status, visibility) VALUES (43, 'PUBLISHED', 'PRIVATE'), (44, 'DRAFT', 'PRIVATE'), (45, 'SCHEDULED', 'PUBLIC'), (46, 'PUBLISHED', 'UNLISTED')");
        new org.springframework.jdbc.datasource.init.ResourceDatabasePopulator(
                new org.springframework.core.io.ClassPathResource("db/migration/V7__archive_owner_only_videos.sql"))
                .execute(jdbc.getDataSource());
        assertEquals("ARCHIVED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 43", String.class));
        assertEquals("PRIVATE", jdbc.queryForObject("SELECT visibility FROM videos WHERE id = 43", String.class));
        assertEquals("DRAFT", jdbc.queryForObject("SELECT status FROM videos WHERE id = 44", String.class));
        assertEquals("SCHEDULED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 45", String.class));
        assertEquals("UNLISTED", jdbc.queryForObject("SELECT visibility FROM videos WHERE id = 46", String.class));
        assertEquals("PUBLISHED", jdbc.queryForObject("SELECT status FROM videos WHERE id = 42", String.class));
    }
}
