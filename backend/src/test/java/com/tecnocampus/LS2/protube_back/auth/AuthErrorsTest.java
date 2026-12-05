package com.tecnocampus.LS2.protube_back.auth;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.util.Map;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AuthErrorsTest {
    private final AuthService auth = mock(AuthService.class);
    private final AuthController controller = new AuthController(auth, mock(AttemptLimiter.class), mock(GoogleAuth.class), mock(TurnstileVerifier.class), false);
    private final org.springframework.test.web.servlet.MockMvc mvc = MockMvcBuilders.standaloneSetup(controller)
            .setControllerAdvice(new AuthErrors()).build();

    @Test void malformedLoginIsReturnedAsClientErrorWithoutInternalDetails() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{invalid"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("no son válidos")));
    }

    @Test void concurrentUniqueConstraintFailureReturnsConflict() throws Exception {
        when(auth.login(any(), any())).thenThrow(new DataIntegrityViolationException("database secret"));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"identifier\":\"test\",\"password\":\"wrong\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("ya existe")))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("database secret"))));
    }

    @Test void fieldErrorsPreserveTheirStatusAndClientMessage() throws Exception {
        when(auth.login(any(), any())).thenThrow(new AuthFailure(422, "Invalid", Map.of("password", "Try again")));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"identifier\":\"test\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.fields.password").value("Try again"));
    }
}
