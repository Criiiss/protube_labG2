package com.tecnocampus.LS2.protube_back.analytics;

import com.tecnocampus.LS2.protube_back.auth.AttemptLimiter;
import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import com.tecnocampus.LS2.protube_back.auth.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AnalyticsControllerTest {
    AnalyticsTracker tracker = mock(AnalyticsTracker.class);
    AnalyticsService service = mock(AnalyticsService.class);
    AuthService auth = mock(AuthService.class);
    MockMvc mvc;
    MockHttpSession session;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(new AnalyticsController(tracker, service, auth, new AttemptLimiter())).build();
        when(auth.version(7L)).thenReturn(0);
        session = new MockHttpSession();
        session.setAttribute("authUser", 7L);
        session.setAttribute("authVersion", 0);
        session.setAttribute("authDeadline", Instant.now().plusSeconds(600));
    }

    @Test void recordsPlaysProgressAndEventsForGuestsAndUsers() throws Exception {
        when(tracker.play(any(), isNull(), eq("UA"), eq("ES"))).thenReturn(12L);
        when(tracker.play(any(), eq(7L), isNull(), isNull())).thenReturn(null); // owner
        mvc.perform(post("/api/analytics/play").header("User-Agent", "UA").header("CF-IPCountry", "ES")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"videoId\":5,\"viewerKey\":\"k\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.playId").value(12));
        mvc.perform(post("/api/analytics/play").session(session).contentType(MediaType.APPLICATION_JSON).content("{\"videoId\":5}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.playId").doesNotExist());
        verify(tracker).play(any(), eq(7L), isNull(), isNull());

        mvc.perform(post("/api/analytics/progress").contentType(MediaType.APPLICATION_JSON)
                .content("{\"playId\":12,\"viewerKey\":\"k\",\"position\":30,\"watched\":31}")).andExpect(status().isNoContent());
        verify(tracker).progress(new AnalyticsTracker.Progress(12L, "k", 30, 31));

        mvc.perform(post("/api/analytics/events").session(session).contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"like\",\"videoIds\":[5],\"viewerKey\":\"k\"}")).andExpect(status().isNoContent());
        verify(tracker).events(new AnalyticsTracker.Events("like", List.of(5L), "k"), 7L);

        doThrow(new AuthFailure(400, "Evento de analíticas no válido.")).when(tracker).events(any(), any());
        mvc.perform(post("/api/analytics/events").contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"x\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Evento de analíticas no válido."));
    }

    @Test void reportsNeedTheOwnerSession() throws Exception {
        mvc.perform(get("/api/analytics/channel")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/analytics/videos/5")).andExpect(status().isUnauthorized());
        verifyNoInteractions(service);

        mvc.perform(get("/api/analytics/channel").param("from", "2026-11-01").param("to", "2026-11-30").session(session))
                .andExpect(status().isOk());
        verify(service).channel(7L, LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30));
        mvc.perform(get("/api/analytics/videos/5").session(session)).andExpect(status().isOk());
        verify(service).video(7L, 5L, null, null);
    }

    @Test void aggregatorNeverBreaksTheScheduler() {
        PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
        when(transactions.getTransaction(any())).thenThrow(new IllegalStateException("db down"));
        var aggregator = new AnalyticsAggregator(mock(JdbcTemplate.class), transactions);
        aggregator.run(); // shouldn't throw
        aggregator.run();
    }
}
