package com.tecnocampus.LS2.protube_back.playlists;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PlaylistServiceTest {
    JdbcTemplate jdbc;
    PlaylistService service;

    @BeforeEach void setup() {
        jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:playlist" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""));
        service = new PlaylistService(jdbc);
        jdbc.execute("CREATE TABLE users (id BIGINT PRIMARY KEY, username VARCHAR(100))");
        jdbc.execute("CREATE TABLE playlists (id BIGINT PRIMARY KEY, owner_id BIGINT, title VARCHAR(150), description VARCHAR(5000), visibility VARCHAR(20), created_at TIMESTAMP DEFAULT now(), updated_at TIMESTAMP DEFAULT now())");
        jdbc.execute("CREATE TABLE videos (id BIGINT PRIMARY KEY, owner_id BIGINT, title VARCHAR(100), duration_sec BIGINT, view_count BIGINT, created_at TIMESTAMP DEFAULT now(), thumbnail_name VARCHAR(255), status VARCHAR(20), visibility VARCHAR(20))");
        jdbc.execute("CREATE TABLE playlist_videos (playlist_id BIGINT, video_id BIGINT, position INT, PRIMARY KEY (playlist_id, video_id))");
        jdbc.update("INSERT INTO users VALUES (1, 'ana'), (2, 'other')");
        jdbc.update("INSERT INTO playlists (id, owner_id, title, description, visibility) VALUES (10, 1, 'Favorites', 'Description', 'PUBLIC'), (11, 1, 'Secret', NULL, 'PRIVATE')");
    }

    void video(long id, String thumbnail, String visibility, String status) {
        jdbc.update("INSERT INTO videos (id, owner_id, title, duration_sec, view_count, thumbnail_name, status, visibility) VALUES (?, 1, ?, 60, 42, ?, ?, ?)",
                id, "Video " + id, thumbnail, status, visibility);
        jdbc.update("INSERT INTO playlist_videos VALUES (10, ?, ?)", id, id);
    }

    @Test void returnsEachVideosThumbnailInPlaylistOrderAndReflectsChanges() {
        String[] stored = {"uploads/one.jpg", "/media/two.jpg", "https://example.com/three.jpg", "http://example.com/four.jpg", null, "", "  "};
        String[] expected = {"/media/uploads/one.jpg", "/media/two.jpg", "https://example.com/three.jpg", "http://example.com/four.jpg", "/dog.png", "/dog.png", "/dog.png"};
        for (int i = 0; i < stored.length; i++) video(i + 1, stored[i], "PUBLIC", "PUBLISHED");
        var detail = service.get(10, null);
        assertFalse(detail.mine());
        assertEquals("ana", detail.owner());
        assertEquals(Arrays.asList(expected), detail.videos().stream().map(v -> v.thumbnail()).toList());
        assertEquals(List.of("1", "2", "3", "4", "5", "6", "7"), detail.videos().stream().map(v -> v.id()).toList());
        jdbc.update("UPDATE videos SET thumbnail_name = 'updated.jpg' WHERE id = 1");
        assertEquals("/media/updated.jpg", service.get(10, 1L).videos().get(0).thumbnail());
    }

    @Test void preservesPlaylistPermissionsAndPublicVideoFiltering() {
        video(1, "public.jpg", "PUBLIC", "PUBLISHED");
        video(2, "private.jpg", "PRIVATE", "PUBLISHED");
        video(3, "draft.jpg", "PUBLIC", "DRAFT");
        assertEquals(1, service.get(10, 2L).videos().size());
        assertEquals(3, service.get(10, 1L).videos().size());
        assertTrue(service.get(11, 1L).mine());
        assertThrows(AuthFailure.class, () -> service.get(11, null));
        assertThrows(AuthFailure.class, () -> service.get(11, 2L));
        assertThrows(AuthFailure.class, () -> service.get(99, 1L));
    }

    @Test void listsAddsRemovesAndDeletesOnlyOwnedPlaylists() {
        video(1, "one.jpg", "PUBLIC", "PUBLISHED");
        assertTrue(service.mine(1, 1L).stream().anyMatch(p -> p.hasVideo() && p.videoCount() == 1));
        assertTrue(service.mine(1, null).stream().noneMatch(PlaylistService.Summary::hasVideo));
        assertTrue(service.mine(2, 1L).isEmpty());
        service.removeVideo(1, 10, "1");
        service.addVideo(1, 10, "1");
        service.addVideo(1, 10, "1");
        assertEquals(1, service.get(10, 1L).videos().size());
        video(2, "private.jpg", "PRIVATE", "DRAFT");
        service.addVideo(1, 11, "2");
        assertEquals("/media/private.jpg", service.get(11, 1L).videos().get(0).thumbnail());
        assertThrows(AuthFailure.class, () -> service.addVideo(1, 10, "999"));
        jdbc.update("UPDATE videos SET owner_id = 2 WHERE id = 2");
        assertThrows(AuthFailure.class, () -> service.addVideo(1, 10, "2"));
        for (String id : new String[]{null, "studio-id"})
            assertThrows(AuthFailure.class, () -> service.addVideo(1, 10, id));
        assertThrows(AuthFailure.class, () -> service.delete(2, 10));
        assertThrows(AuthFailure.class, () -> service.delete(1, 99));
        service.delete(1, 11);
        assertThrows(AuthFailure.class, () -> service.get(11, 1L));
    }

    @Test void validatesCreationAndNormalizesFields() {
        JdbcTemplate mockJdbc = mock(JdbcTemplate.class);
        PlaylistService creating = new PlaylistService(mockJdbc);
        when(mockJdbc.queryForObject(anyString(), eq(Long.class), any(), any(), any(), any())).thenReturn(20L);
        assertThrows(AuthFailure.class, () -> creating.create(1, null));
        for (String title : new String[]{null, " ", "x".repeat(151)})
            assertThrows(AuthFailure.class, () -> creating.create(1, new PlaylistService.NewPlaylist(title, null, null)));
        assertThrows(AuthFailure.class, () -> creating.create(1, new PlaylistService.NewPlaylist("OK", "x".repeat(5001), null)));
        assertThrows(AuthFailure.class, () -> creating.create(1, new PlaylistService.NewPlaylist("OK", null, "INVALID")));
        assertEquals("PUBLIC", creating.create(1, new PlaylistService.NewPlaylist(" OK ", null, null)).visibility());
        assertEquals("PRIVATE", creating.create(1, new PlaylistService.NewPlaylist("OK", " ", "PRIVATE")).visibility());
        assertEquals("OK", creating.create(1, new PlaylistService.NewPlaylist(" OK ", " Description ", "PUBLIC")).title());
        verify(mockJdbc).queryForObject(anyString(), eq(Long.class), eq(1L), eq("OK"), eq("Description"), eq("PUBLIC"));
    }
}
