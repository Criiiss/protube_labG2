package com.tecnocampus.LS2.protube_back.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import java.io.IOException;
import java.net.http.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class TurnstileVerifierTest {
    HttpClient client;
    HttpResponse<String> response;
    TurnstileVerifier verifier;
    @SuppressWarnings("unchecked")
    @BeforeEach void setup() throws Exception {
        client = mock(HttpClient.class); response = mock(HttpResponse.class);
        when(client.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(response);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("{\"success\":true,\"hostname\":\"protube.test\",\"action\":\"register\"}");
        verifier = new TurnstileVerifier(new ObjectMapper(), "site-key", "secret-key", " protube.test, ,localhost ", false, client);
    }

    @Test void validatesWithTheOfficialEndpointAndNeverExposesTheSecret() throws Exception {
        verifier.verify("token");
        var request = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(client).send(request.capture(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        assertEquals("https://challenges.cloudflare.com/turnstile/v0/siteverify", request.getValue().uri().toString());
        assertEquals("POST", request.getValue().method());
        assertTrue(request.getValue().timeout().orElseThrow().toSeconds() <= 10);
        assertEquals("site-key", verifier.siteKey());
    }

    @ParameterizedTest @NullAndEmptySource @ValueSource(strings = {" "})
    void rejectsMissingTokensWithoutContactingCloudflare(String token) {
        assertEquals(400, assertThrows(AuthFailure.class, () -> verifier.verify(token)).status);
        verifyNoInteractions(client);
    }
    @Test void rejectsOversizedTokens() {
        assertThrows(AuthFailure.class, () -> verifier.verify("x".repeat(2049)));
        verifyNoInteractions(client);
    }
    @ParameterizedTest @ValueSource(strings = {
        "null", "{}", "{\"success\":\"true\"}", "{\"success\":false,\"error-codes\":[\"timeout-or-duplicate\"]}",
        "{\"success\":true,\"hostname\":\"attacker.test\",\"action\":\"register\"}",
        "{\"success\":true,\"hostname\":\"protube.test\",\"action\":\"login\"}",
        "{\"success\":true,\"hostname\":\"protube.test\"}"
    }) void rejectsInvalidExpiredReusedOrWrongContextTokens(String body) {
        when(response.body()).thenReturn(body);
        assertEquals(400, assertThrows(AuthFailure.class, () -> verifier.verify("token")).status);
    }
    @Test void failsClosedForUpstreamErrorsAndMalformedJson() throws Exception {
        when(response.statusCode()).thenReturn(500);
        assertEquals(503, assertThrows(AuthFailure.class, () -> verifier.verify("token")).status);
        when(response.statusCode()).thenReturn(200); when(response.body()).thenReturn("not-json");
        assertEquals(503, assertThrows(AuthFailure.class, () -> verifier.verify("token")).status);
        when(client.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenThrow(new IOException("timeout"));
        assertEquals(503, assertThrows(AuthFailure.class, () -> verifier.verify("token")).status);
    }
    @Test void preservesInterruptionAndRefusesRegistration() throws Exception {
        when(client.send(any(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenThrow(new InterruptedException());
        try {
            assertEquals(503, assertThrows(AuthFailure.class, () -> verifier.verify("token")).status);
            assertTrue(Thread.currentThread().isInterrupted());
        } finally { Thread.interrupted(); }
    }
    @Test void refusesMissingConfigurationAndTestKeysOutsideExplicitTestMode() {
        for (String[] keys : new String[][]{{"", "secret", "localhost"}, {"site", "", "localhost"}, {"site", "secret", " "},
                {"1x00000000000000000000AA", "secret", "localhost"}, {"site", "1x000dummy", "localhost"}}) {
            var disabled = new TurnstileVerifier(new ObjectMapper(), keys[0], keys[1], keys[2], false, client);
            assertEquals("", disabled.siteKey());
            assertEquals(503, assertThrows(AuthFailure.class, () -> disabled.verify("token")).status);
        }
        verifyNoInteractions(client);
    }
    @Test void supportsOfficialDummyKeysOnlyWithExplicitPermission() {
        var test = new TurnstileVerifier(new ObjectMapper(), "1x00000000000000000000AA", "1x000dummy", "localhost", true, client);
        when(response.body()).thenReturn("{\"success\":true}");
        assertDoesNotThrow(() -> test.verify("XXXX.DUMMY.TOKEN.XXXX"));
        assertFalse(test.siteKey().isBlank());
        assertEquals("site", new TurnstileVerifier(new ObjectMapper(), "site", "secret", "localhost", false).siteKey());
    }
}
