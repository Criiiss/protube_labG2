package com.tecnocampus.LS2.protube_back.auth;

import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import java.time.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class GoogleAuthFailuresTest {
    private final SpringDataUserRepository users = mock(SpringDataUserRepository.class);
    private final AuthService auth = mock(AuthService.class);
    private MockRestServiceServer server;
    private GoogleAuth google;

    @BeforeEach void setup() {
        var builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        google = new GoogleAuth("client", "secret", "http://localhost/callback", "http://localhost:5173",
                users, mock(SpringDataProfileRepository.class), mock(AuthAccounts.class), auth, builder);
        when(auth.minimumAge()).thenReturn(13);
    }
    private MockHttpServletRequest start() {
        var request = new MockHttpServletRequest();
        assertTrue(google.start(request).contains("scope=openid%20email%20profile"));
        return request;
    }
    private String state(MockHttpServletRequest request) {
        return (String) request.getSession().getAttribute("googleState");
    }
    private void token(String body) {
        server.expect(requestTo("https://oauth2.googleapis.com/token")).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }
    private void identity(String body) {
        token("{\"access_token\":\"test-token\"}");
        server.expect(requestTo("https://www.googleapis.com/oauth2/v3/userinfo")).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    @ParameterizedTest
    @CsvSource({"'',secret", "client,''"})
    void refusesToStartWithoutBothCredentials(String id, String secret) {
        var disabled = new GoogleAuth(id, secret, "callback", "frontend", users, mock(SpringDataProfileRepository.class),
                mock(AuthAccounts.class), auth, RestClient.builder());
        assertFalse(disabled.enabled());
        assertEquals(503, assertThrows(AuthFailure.class, () -> disabled.start(new MockHttpServletRequest())).status);
    }
    @Test void exposesOnlyTheConfiguredFrontendLocation() { assertEquals("http://localhost:5173", google.frontend()); }

    @Test void rejectsMissingSessionCodeStateAndDeadlineBeforeCallingProvider() {
        assertThrows(AuthFailure.class, () -> google.callback("code", "state", new MockHttpServletRequest()));
        var missingCode = start();
        assertThrows(AuthFailure.class, () -> google.callback(null, state(missingCode), missingCode));
        assertNull(missingCode.getSession().getAttribute("googleState"));
        var missingState = start();
        assertThrows(AuthFailure.class, () -> google.callback("code", null, missingState));
        var deadline = start();
        String state = state(deadline);
        deadline.getSession().removeAttribute("googleExpires");
        assertThrows(AuthFailure.class, () -> google.callback("code", state, deadline));
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "{}", "{\"access_token\":null}"})
    void rejectsMissingProviderAccessToken(String body) {
        var request = start(); token(body);
        assertEquals(401, assertThrows(AuthFailure.class, () -> google.callback("code", state(request), request)).status);
        server.verify();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "{}", "{\"email_verified\":false}", "{\"email_verified\":true,\"sub\":\"\"}"})
    void refusesUnverifiedOrUnidentifiedGoogleUsers(String body) {
        var request = start(); identity(body);
        assertEquals(401, assertThrows(AuthFailure.class, () -> google.callback("code", state(request), request)).status);
        server.verify();
    }

    @Test void refusesImplicitLinkToExistingLocalAccount() {
        var request = start();
        identity("{\"email_verified\":true,\"sub\":\"google-id\",\"email\":\"EXISTING@example.com\"}");
        when(users.existsByEmail("existing@example.com")).thenReturn(true);
        assertEquals(409, assertThrows(AuthFailure.class, () -> google.callback("code", state(request), request)).status);
        verify(users, never()).saveAndFlush(org.mockito.ArgumentMatchers.any());
    }

    @Test void completingGoogleSignupRequiresFreshPendingIdentity() throws Exception {
        var form = new AuthController.GoogleRegistration("user_name", LocalDate.of(2000, 1, 1), true);
        assertEquals(401, assertThrows(AuthFailure.class, () -> google.complete(form, new MockHttpServletRequest())).status);
        var invalid = new MockHttpServletRequest();
        invalid.getSession().setAttribute("googleIdentity", "invalid");
        assertEquals(401, assertThrows(AuthFailure.class, () -> google.complete(form, invalid)).status);
        var request = start();
        identity("{\"email_verified\":true,\"sub\":\"google-id\",\"email\":\"user@example.com\"}");
        assertNull(google.callback("code", state(request), request));
        Object identity = request.getSession().getAttribute("googleIdentity");
        var constructor = identity.getClass().getDeclaredConstructor(String.class, String.class, String.class, Instant.class);
        constructor.setAccessible(true);
        request.getSession().setAttribute("googleIdentity", constructor.newInstance("google-id", "user@example.com", "Name", Instant.now().minusSeconds(1)));
        assertEquals(401, assertThrows(AuthFailure.class, () -> google.complete(form, request)).status);
    }

    @Test void reportsMissingBirthDateAndUsernameAndDuplicateUsername() {
        var request = start();
        identity("{\"email_verified\":true,\"sub\":\"google-id\",\"email\":\"user@example.com\"}");
        google.callback("code", state(request), request);
        var missing = assertThrows(AuthFailure.class, () -> google.complete(new AuthController.GoogleRegistration(null, null, false), request));
        assertTrue(missing.fields.keySet().containsAll(java.util.List.of("username", "birthDate", "acceptTerms")));
        when(users.existsByUsernameIgnoreCase("taken")).thenReturn(true);
        var duplicate = assertThrows(AuthFailure.class, () -> google.complete(
                new AuthController.GoogleRegistration("taken", LocalDate.of(2000, 1, 1), true), request));
        assertTrue(duplicate.fields.containsKey("username"));
        assertFalse(duplicate.fields.containsKey("birthDate"));
    }
}
