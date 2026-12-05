package com.tecnocampus.LS2.protube_back.videos;

import com.tecnocampus.LS2.protube_back.videos.application.service.ChannelVideoService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ChannelVideoServiceIntegrationTest {
    private JdbcTemplate jdbc;
    private ChannelVideoService service;

    @BeforeEach
    void setUp() {
        jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:channelVideos;DB_CLOSE_DELAY=-1", "sa", ""));
        jdbc.execute("DROP ALL OBJECTS");
        jdbc.execute("CREATE TABLE users (id BIGINT PRIMARY KEY, username VARCHAR(100))");
        jdbc.execute("CREATE TABLE user_profiles (user_id BIGINT PRIMARY KEY, display_name VARCHAR(100), avatar_url VARCHAR(255))");
        jdbc.execute("""
                CREATE TABLE videos (
                    id BIGINT PRIMARY KEY, owner_id BIGINT, title VARCHAR(100), description VARCHAR(255),
                    view_count BIGINT, created_at TIMESTAMP, duration_sec BIGINT, file_name VARCHAR(255),
                    thumbnail_name VARCHAR(255), status VARCHAR(30), visibility VARCHAR(30)
                )
                """);
        jdbc.update("INSERT INTO users VALUES (1, 'owner'), (2, 'other')");
        service = new ChannelVideoService(jdbc);
    }

    @Test
    void publicListingHidesOtherOwnersAndNonPublicOrUnpublishedVideosAndSortsNewestFirst() {
        insert(1, 1, "PUBLISHED", "PUBLIC", "2026-01-01T10:00:00Z");
        insert(2, 1, "PUBLISHED", "PUBLIC", "2026-02-01T10:00:00Z");
        insert(3, 2, "PUBLISHED", "PUBLIC", "2026-03-01T10:00:00Z");
        insert(4, 1, "PUBLISHED", "PRIVATE", "2026-03-01T10:00:00Z");
        insert(5, 1, "PUBLISHED", "UNLISTED", "2026-03-01T10:00:00Z");
        for (String status : List.of("DRAFT", "SCHEDULED", "ARCHIVED", "PROCESSING", "ERROR")) {
            insert(6 + List.of("DRAFT", "SCHEDULED", "ARCHIVED", "PROCESSING", "ERROR").indexOf(status),
                    1, status, "PUBLIC", "2026-03-01T10:00:00Z");
        }
        assertEquals(List.of("2", "1"), service.getPublicVideosByUserId(1L).stream().map(video -> video.id()).toList());
    }

    @Test
    void mapsPublicVideosWithAndWithoutAProfile() {
        insert(1, 1, "PUBLISHED", "PUBLIC", "2026-01-01T10:00:00Z");
        var noProfile = service.getPublicVideosByUserId(1L).getFirst();
        assertEquals("owner", noProfile.channel());
        assertNull(noProfile.displayName());
        assertNull(noProfile.avatarUrl());
        assertEquals("/media/clip.mp4", noProfile.videoUrl());
        assertEquals("/media/thumb.png", noProfile.thumbnail());
        assertEquals("1:01", noProfile.duration());
        assertEquals("2026-01-01T10:00:00Z", noProfile.createdAt());
        jdbc.update("INSERT INTO user_profiles VALUES (1, 'Friendly Owner', '/media/avatar.png')");
        var withProfile = service.getPublicVideosByUserId(1L).getFirst();
        assertEquals("Friendly Owner", withProfile.displayName());
        assertEquals("/media/avatar.png", withProfile.avatarUrl());
    }

    @Test
    void returnsAnEmptyListForAnUnknownChannel() {
        assertTrue(service.getPublicVideosByUserId(99L).isEmpty());
    }

    private void insert(long id, long owner, String status, String visibility, String createdAt) {
        jdbc.update("INSERT INTO videos VALUES (?, ?, 'Title', 'Description', 12, ?, 61, 'clip.mp4', 'thumb.png', ?, ?)",
                id, owner, Timestamp.from(Instant.parse(createdAt)), status, visibility);
    }

    @Test
    void ownerCanListScheduledDraftAndArchivedVideosWithTheirMetadata() {
        jdbc.update("INSERT INTO user_profiles VALUES (1, 'Owner name', 'avatar.png')");
        long id = 1;
        for (String status : List.of("DRAFT", "SCHEDULED", "ARCHIVED")) {
            insert(id++, 1, status, "PRIVATE", "2026-01-01T10:00:00Z");
            insert(id++, 2, status, "PRIVATE", "2026-01-01T10:00:00Z");
            var result = service.getOwnerVideosByStatus(1L, status);
            assertEquals(1, result.size());
            assertEquals(status, result.getFirst().status());
            assertEquals("PRIVATE", result.getFirst().visibility());
            assertEquals("Owner name", result.getFirst().displayName());
            assertEquals("/media/avatar.png", result.getFirst().avatarUrl());
            assertEquals("Description", result.getFirst().description());
        }
        assertTrue(service.getPublicVideosByUserId(1L).isEmpty());
    }

    @Test
    void ownerListingIncludesPrivateAndUnlistedPublishedVideosWithoutRevealingThemPublicly() {
        insert(1, 1, "PUBLISHED", "PUBLIC", "2026-01-01T10:00:00Z");
        insert(2, 1, "PUBLISHED", "PRIVATE", "2026-02-01T10:00:00Z");
        insert(3, 1, "PUBLISHED", "UNLISTED", "2026-03-01T10:00:00Z");
        assertEquals(List.of("3", "2", "1"), service.getOwnerVideosByStatus(1L, "PUBLISHED").stream().map(video -> video.id()).toList());
        assertNull(service.getOwnerVideosByStatus(1L, "PUBLISHED").getFirst().displayName());
        assertEquals(List.of("1"), service.getPublicVideosByUserId(1L).stream().map(video -> video.id()).toList());
    }
}
