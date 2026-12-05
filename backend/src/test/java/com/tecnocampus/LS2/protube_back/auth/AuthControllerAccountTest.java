package com.tecnocampus.LS2.protube_back.auth;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import java.time.Instant;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AuthControllerAccountTest {
    private final AuthService auth = mock(AuthService.class);
    private final AttemptLimiter limiter = mock(AttemptLimiter.class);
    private final AuthController controller = new AuthController(auth, limiter, mock(GoogleAuth.class), mock(TurnstileVerifier.class), true);

    private MockHttpServletRequest authenticated() {
        var request = new MockHttpServletRequest();
        request.getSession().setAttribute("authUser", 1L);
        request.getSession().setAttribute("authVersion", 0);
        request.getSession().setAttribute("authDeadline", Instant.now().plusSeconds(120));
        when(auth.version(1L)).thenReturn(0);
        return request;
    }

    @Test void accountDataComesFromTheAuthenticatedUser() {
        var request = authenticated();
        var expected = new AuthService.Account("user@example.com", true, "LOCAL");
        when(auth.account(1L)).thenReturn(expected);
        assertEquals(expected, controller.account(request));
        verify(auth).account(1L);
        assertEquals(401, assertThrows(AuthFailure.class, () -> controller.account(new MockHttpServletRequest())).status);
    }

    @Test void passwordEmailIsRateLimitedForTheAuthenticatedAccount() {
        var request = authenticated();
        assertTrue(controller.passwordEmail(request).get("message").contains("email"));
        verify(limiter).check("mail:" + request.getRemoteAddr(), 5);
        verify(auth).sendPasswordReset(1L);
    }

    @Test void confirmedDeletionInvalidatesTheSessionAndExpiresSecureCookie() {
        var request = authenticated();
        var session = (MockHttpSession) request.getSession();
        var response = new MockHttpServletResponse();
        assertTrue(controller.deleteAccount(new AuthController.Confirmation("ValidPass1"), request, response)
                .get("message").contains("eliminado"));
        verify(limiter).check("delete-account:1", 5);
        verify(auth).deleteAccount(1L, "ValidPass1");
        assertTrue(session.isInvalid());
        String cookie = response.getHeader("Set-Cookie");
        assertNotNull(cookie);
        assertTrue(cookie.contains("Max-Age=0"));
        assertTrue(cookie.contains("Secure"));
        assertTrue(cookie.contains("HttpOnly"));
        assertTrue(cookie.contains("SameSite=Lax"));
        assertDoesNotThrow(() -> controller.logout(new MockHttpServletRequest(), new MockHttpServletResponse()));
    }

    @Test void optionalIdentityAcceptsGuestsAndValidSessionsButExpiresStaleSessions() {
        assertNull(AuthController.optionalUser(new MockHttpServletRequest(), auth));
        var malformed = new MockHttpServletRequest();
        malformed.getSession().setAttribute("authUser", "1");
        assertNull(AuthController.optionalUser(malformed, auth));
        var request = authenticated();
        assertEquals(1L, AuthController.optionalUser(request, auth));
        request.getSession().setAttribute("authDeadline", Instant.now().minusSeconds(1));
        var expired = (MockHttpSession) request.getSession();
        assertNull(AuthController.optionalUser(request, auth));
        assertTrue(expired.isInvalid());
    }

    @Test void optionalIdentityDoesNotSilenceOtherAuthorizationFailures() {
        var request = authenticated();
        var forbidden = new AuthFailure(403, "Forbidden");
        when(auth.version(1L)).thenThrow(forbidden);
        assertSame(forbidden, assertThrows(AuthFailure.class, () -> AuthController.optionalUser(request, auth)));
    }
}
