package com.tecnocampus.LS2.protube_back.analytics;

import com.tecnocampus.LS2.protube_back.auth.AuthMail;
import com.tecnocampus.LS2.protube_back.auth.AuthService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.isA;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// The whole app (Spring, AuthGuard, sessions, Flyway) against a real Postgres, through HTTP
@SpringBootTest(properties = { "pro_tube.store.dir=target/test-media", "pro_tube.load_initial_data=false" })
@AutoConfigureMockMvc
@Testcontainers
class AnalyticsHttpTest {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }
    @Autowired MockMvc mvc;
    @Autowired AuthService auth;
    @Autowired JdbcTemplate jdbc;
    @Autowired AnalyticsAggregator aggregator;
    @MockBean AuthMail mail;
    static final String KEY = "11111111-2222-3333-4444-555555555555";

    MockHttpSession login(String name) throws Exception {
        Map<String, String> links = new HashMap<>();
        doAnswer(i -> links.put(i.getArgument(0), i.getArgument(2))).when(mail).send(anyString(), anyString(), anyString());
        auth.register(new AuthService.Registration("Test", name, name + "@example.com", "ValidPass1", "ValidPass1",
                LocalDate.now().minusYears(30), true, "3"));
        auth.consume(links.get(name + "@example.com").split("token=")[1], "verify", null, null);
        var result = mvc.perform(post("/api/auth/login").session(new MockHttpSession()).header("X-Protube-Request", "1").contentType("application/json")
                .content("{\"identifier\":\"" + name + "\",\"password\":\"ValidPass1\"}")).andExpect(status().isOk()).andReturn();
        return (MockHttpSession) result.getRequest().getSession(); // login gives a new session
    }

    long userId(String name) {
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, name);
    }

    @Test void fullFlowFromThePlayerToTheReport() throws Exception {
        var owner = login("creator1");
        var stranger = login("stranger1");
        long video = jdbc.queryForObject("INSERT INTO videos (owner_id, title, file_name, duration_sec) VALUES (?, 'Mi vídeo', 'x.mp4', 20) RETURNING id",
                Long.class, userId("creator1"));

        // without the CSRF header the browser can't send anything
        mvc.perform(post("/api/analytics/play").contentType("application/json").content("{\"videoId\":" + video + ",\"viewerKey\":\"" + KEY + "\"}"))
                .andExpect(status().isForbidden());

        // a guest watches 12 s of a 20 s video -> counts as a view
        var result = mvc.perform(post("/api/analytics/play").header("X-Protube-Request", "1").header("CF-IPCountry", "ES")
                        .contentType("application/json").content("{\"videoId\":" + video + ",\"viewerKey\":\"" + KEY + "\",\"source\":\"search\",\"query\":\"gatos\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.playId").value(isA(Number.class))).andReturn();
        long playId = Long.parseLong(result.getResponse().getContentAsString().replaceAll("\\D", ""));
        jdbc.update("UPDATE video_views SET viewed_at = now() - interval '20 seconds' WHERE id = ?", playId);
        mvc.perform(post("/api/analytics/progress").header("X-Protube-Request", "1").contentType("application/json")
                .content("{\"playId\":" + playId + ",\"viewerKey\":\"" + KEY + "\",\"position\":12,\"watched\":12}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/analytics/events").header("X-Protube-Request", "1").contentType("application/json")
                .content("{\"type\":\"like\",\"videoIds\":[" + video + "],\"viewerKey\":\"" + KEY + "\"}")).andExpect(status().isNoContent());
        mvc.perform(post("/api/analytics/events").header("X-Protube-Request", "1").contentType("application/json")
                .content("{\"type\":\"hack\",\"videoIds\":[" + video + "],\"viewerKey\":\"" + KEY + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/analytics/events").header("X-Protube-Request", "1").contentType("application/json")
                .content("{\"videoIds\":[" + video + "]}")).andExpect(status().isBadRequest());

        // the owner watching their own video gets no playId
        mvc.perform(post("/api/analytics/play").session(owner).header("X-Protube-Request", "1").contentType("application/json")
                .content("{\"videoId\":" + video + ",\"viewerKey\":\"" + KEY + "\"}")).andExpect(jsonPath("$.playId").doesNotExist());

        aggregator.aggregateFrom(LocalDate.of(1970, 1, 1));
        String today = LocalDate.now(ZoneOffset.UTC).toString();

        // only logged users, and each one only sees their own videos
        mvc.perform(get("/api/analytics/channel")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/analytics/channel").session(owner).param("from", today).param("to", today))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.views").value(1))
                .andExpect(jsonPath("$.summary.likes").value(1))
                .andExpect(jsonPath("$.audience.query[0].value").value("gatos"))
                .andExpect(jsonPath("$.audience.country[0].value").value("ES"))
                .andExpect(jsonPath("$.videos[0].title").value("Mi vídeo"));
        mvc.perform(get("/api/analytics/videos/" + video).session(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.retention.length()").value(21));
        mvc.perform(get("/api/analytics/videos/" + video).session(stranger)).andExpect(status().isNotFound());
        mvc.perform(get("/api/analytics/channel").session(stranger)).andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.views").value(0));
        mvc.perform(get("/api/analytics/channel").session(owner).param("from", "nope").param("to", today))
                .andExpect(status().is4xxClientError());

        // deleting the video deletes its analytics too
        jdbc.update("DELETE FROM videos WHERE id = ?", video);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM analytics_daily WHERE video_id = ?", Long.class, video)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM video_events WHERE video_id = ?", Long.class, video)).isZero();
    }
}
