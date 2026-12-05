package com.tecnocampus.LS2.protube_back.subscriptions;

import com.tecnocampus.LS2.protube_back.auth.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.time.Instant;
import java.util.List;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class SubscriptionControllerTest {
    @Test void authenticatesMutationsAndPublishesTheCounterWithoutASession() throws Exception {
        var service = mock(SubscriptionService.class); var auth = mock(AuthService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new SubscriptionController(service, auth)).build();
        var session = new MockHttpSession(); session.setAttribute("authUser", 2L);
        session.setAttribute("authDeadline", Instant.now().plusSeconds(120)); session.setAttribute("authVersion", 0);
        when(auth.version(2L)).thenReturn(0);
        var state = new SubscriptionService.State(7, true, false, true);
        when(service.state("owner", null)).thenReturn(state);
        when(service.change("owner", 2L, true)).thenReturn(state);
        when(service.change("owner", 2L, false)).thenReturn(state);
        when(service.list(2L)).thenReturn(List.of("owner"));
        mvc.perform(get("/api/subscriptions/channels/owner")).andExpect(status().isOk()).andExpect(jsonPath("$.subscribersCount").value(7));
        mvc.perform(put("/api/subscriptions/channels/owner")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/subscriptions/channels/owner")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/subscriptions")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/subscriptions/channels/owner").session(session)).andExpect(status().isOk());
        mvc.perform(delete("/api/subscriptions/channels/owner").session(session)).andExpect(status().isOk());
        mvc.perform(get("/api/subscriptions").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$[0]").value("owner"));
        verify(service).change("owner", 2L, true); verify(service).change("owner", 2L, false);
    }
}
