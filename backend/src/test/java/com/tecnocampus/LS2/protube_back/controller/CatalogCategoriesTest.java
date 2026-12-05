package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.auth.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.*;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CatalogCategoriesTest {
    JdbcTemplate jdbc;
    CatalogController controller;
    AuthService auth;
    AuthAccounts accounts;
    @BeforeEach void setup() {
        jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:catalogCategories" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", ""));
        controller = new CatalogController(jdbc);
        auth = mock(AuthService.class); accounts = mock(AuthAccounts.class);
        ReflectionTestUtils.setField(controller, "auth", auth); ReflectionTestUtils.setField(controller, "accounts", accounts);
    }
    void schema() {
        jdbc.execute("CREATE TABLE users (id BIGINT PRIMARY KEY, username VARCHAR(100))");
        jdbc.execute("CREATE TABLE user_profiles (user_id BIGINT, display_name VARCHAR(100), avatar_url VARCHAR(255))");
        jdbc.execute("""
                CREATE TABLE videos (id BIGINT PRIMARY KEY, owner_id BIGINT, title VARCHAR(100), description VARCHAR(255),
                view_count BIGINT, duration_sec BIGINT, created_at TIMESTAMP, file_name VARCHAR(255), thumbnail_name VARCHAR(255),
                status VARCHAR(30), visibility VARCHAR(30), age_restricted BOOLEAN DEFAULT FALSE)
                """);
        jdbc.execute("CREATE TABLE categories (id BIGINT PRIMARY KEY, name VARCHAR(100))");
        jdbc.execute("CREATE TABLE video_categories (video_id BIGINT, category_id BIGINT)");
        jdbc.update("INSERT INTO users VALUES (1, 'owner'), (2, 'other'), (3, 'viewer')");
    }
    void insert(long id, long owner, String status, String visibility, boolean adult) {
        jdbc.update("INSERT INTO videos VALUES (?, ?, 'Title', 'Description', 42, 125, CURRENT_TIMESTAMP, 'clip.mp4', 'thumb.jpg', ?, ?, ?)", id, owner, status, visibility, adult);
    }
    @Test void exposesDatabaseIdsAndEveryVideoCategoryWithoutDuplicatingVideos() throws Exception {
        schema();
        jdbc.update("INSERT INTO categories VALUES (7, 'animals'), (8, 'science'), (9, 'empty category')");
        insert(1, 1, "PUBLISHED", "PUBLIC", false); insert(2, 1, "PUBLISHED", "PUBLIC", false);
        jdbc.update("INSERT INTO video_categories VALUES (1, 7), (1, 8)");
        assertEquals(List.of("7", "9", "8"), controller.categories().stream().map(CatalogController.Category::id).toList());
        var videos = controller.videos();
        assertEquals(2, videos.size());
        var categorized = videos.stream().filter(v -> v.id().equals("1")).findFirst().orElseThrow();
        assertEquals(List.of("7", "8"), categorized.categoryIds());
        assertEquals("animals", categorized.categoryId());
        assertTrue(videos.stream().filter(v -> v.id().equals("2")).findFirst().orElseThrow().categoryIds().isEmpty());
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(controller).build();
        mvc.perform(get("/api/catalog/categories")).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value("7"))
                .andExpect(jsonPath("$[0].label").value("animals"));
        mvc.perform(get("/api/catalog")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
    }
    @Test void handlesEmptySchemasAndUncategorizedVideos() {
        assertTrue(controller.categories().isEmpty()); assertTrue(controller.videos().isEmpty());
        schema(); assertTrue(controller.categories().isEmpty());
        insert(1, 1, "PUBLISHED", "PUBLIC", false);
        jdbc.execute("DROP TABLE categories");
        assertTrue(controller.categories().isEmpty());
        assertTrue(controller.videos().getFirst().categoryIds().isEmpty());
        jdbc.execute("DROP TABLE video_categories");
        assertEquals("all", controller.videos().getFirst().categoryId());
    }
    MockHttpServletRequest viewer(long id) {
        var request = new MockHttpServletRequest(); var session = request.getSession();
        session.setAttribute("authUser", id); session.setAttribute("authDeadline", Instant.now().plusSeconds(120));
        session.setAttribute("authVersion", 0); when(auth.version(id)).thenReturn(0); return request;
    }
    @Test void categoriesDoNotBypassVisibilityPublicationOrAgeRules() {
        schema();
        insert(1, 1, "PUBLISHED", "PUBLIC", false); insert(2, 2, "PUBLISHED", "PUBLIC", true);
        insert(3, 1, "DRAFT", "PRIVATE", false); insert(4, 1, "SCHEDULED", "PUBLIC", false);
        insert(5, 1, "ARCHIVED", "PRIVATE", false); insert(6, 1, "PUBLISHED", "UNLISTED", false);
        assertEquals(List.of("1"), controller.catalog(new MockHttpServletRequest()).stream().map(CatalogController.Video::id).toList());
        var request = viewer(3);
        assertEquals(1, controller.catalog(request).size());
        var account = new AuthAccount(); when(accounts.findById(3L)).thenReturn(Optional.of(account));
        assertEquals(1, controller.catalog(request).size());
        account.birthDate = LocalDate.now().minusYears(17); assertEquals(1, controller.catalog(request).size());
        account.birthDate = LocalDate.now().minusYears(18); assertEquals(2, controller.catalog(request).size());
        assertEquals(2, controller.catalog(viewer(2)).size());
    }
    @Test void keepsMediaMetadataFallbacksAndExternalUrlsWorking() {
        schema(); insert(1, 1, "PUBLISHED", "PUBLIC", false);
        for (String path : Arrays.asList(null, " ", "http://media.test/a", "https://media.test/a", "/api/studio/play/a", "data:image/png;base64,abc", "local.jpg")) {
            jdbc.update("DELETE FROM user_profiles");
            jdbc.update("INSERT INTO user_profiles VALUES (1, 'Display name', ?)", path);
            jdbc.update("UPDATE videos SET file_name = ?, thumbnail_name = ?, created_at = NULL WHERE id = 1", path, path);
            var video = controller.videos().getFirst();
            boolean missing = path == null || path.isBlank();
            boolean absolute = !missing && (path.startsWith("http") || path.startsWith("/"));
            assertEquals(missing ? null : absolute ? path : "/media/" + path, video.videoUrl());
            assertEquals(missing ? "/dog.png" : absolute ? path : "/media/" + path, video.thumbnail());
            assertEquals(missing ? null : absolute || path.startsWith("data:") ? path : "/media/" + path, video.avatarUrl());
            assertEquals("Display name", video.displayName()); assertEquals("Description", video.description());
            assertEquals("2:05", video.duration()); assertEquals("42 visualizaciones", video.views()); assertNull(video.createdAt());
        }
    }
}
