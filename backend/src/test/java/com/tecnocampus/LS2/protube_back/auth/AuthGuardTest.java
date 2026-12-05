package com.tecnocampus.LS2.protube_back.auth;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import java.time.Instant;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AuthGuardTest {
    private final AuthService auth = mock(AuthService.class);
    private final AuthGuard guard = new AuthGuard(auth);

    @ParameterizedTest
    @ValueSource(strings = {"/api/auth/login", "/api/profiles/me", "/api/playlists", "/api/studio/videos", "/api/catalog"})
    void rejectsCrossSiteMutationsBeforeCallingDownstream(String path) throws Exception {
        var request = new MockHttpServletRequest("POST", path);
        var response = new MockHttpServletResponse();
        var chain = mock(FilterChain.class);
        guard.doFilterInternal(request, response, chain);
        assertEquals(403, response.getStatus());
        assertTrue(response.getContentAsString().contains("Solicitud no permitida"));
        assertEquals("no-store", response.getHeader("Cache-Control"));
        verifyNoInteractions(chain, auth);
    }

    @ParameterizedTest
    @ValueSource(strings = {"GET", "HEAD", "OPTIONS"})
    void readAndPreflightRequestsDoNotNeedMutationHeader(String method) throws Exception {
        var request = new MockHttpServletRequest(method, "/api/auth/config");
        var response = new MockHttpServletResponse();
        var chain = mock(FilterChain.class);
        guard.doFilterInternal(request, response, chain);
        verify(chain).doFilter(request, response);
        assertEquals(200, response.getStatus());
    }

    @Test void allowsAuthenticatedMutationsAndUnrelatedPublicResources() throws Exception {
        var request = new MockHttpServletRequest("PUT", "/api/studio/videos");
        request.addHeader("X-Protube-Request", "1");
        var response = new MockHttpServletResponse();
        var chain = mock(FilterChain.class);
        guard.doFilterInternal(request, response, chain);
        verify(chain).doFilter(request, response);
        var publicRequest = new MockHttpServletRequest("GET", "/media/file.mp4");
        var publicResponse = new MockHttpServletResponse();
        guard.doFilterInternal(publicRequest, publicResponse, chain);
        assertNull(publicResponse.getHeader("Cache-Control"));
        verify(chain).doFilter(publicRequest, publicResponse);
    }

    @Test void deniesOtherUsersProfilesAndMissingSessions() throws Exception {
        var request = new MockHttpServletRequest("GET", "/api/profiles/me");
        var response = new MockHttpServletResponse();
        var chain = mock(FilterChain.class);
        guard.doFilterInternal(request, response, chain);
        assertEquals(401, response.getStatus());
        authenticate(request);
        request.setParameter("userId", "2");
        response = new MockHttpServletResponse();
        guard.doFilterInternal(request, response, chain);
        assertEquals(403, response.getStatus());
        verifyNoInteractions(chain);
        request.setParameter("userId", "1");
        response = new MockHttpServletResponse();
        guard.doFilterInternal(request, response, chain);
        verify(chain).doFilter(request, response);
    }

    @Test void checksContextPathsAndSemicolonParametersWithoutBlockingPreflight() throws Exception {
        var request = new MockHttpServletRequest("PATCH", "/protube/api/profiles/me;jsessionid=abc");
        request.setContextPath("/protube");
        request.addHeader("X-Protube-Request", "1");
        authenticate(request);
        request.setParameter("userId", "1");
        var response = new MockHttpServletResponse();
        var chain = mock(FilterChain.class);
        guard.doFilterInternal(request, response, chain);
        verify(chain).doFilter(request, response);
        var options = new MockHttpServletRequest("OPTIONS", "/api/profiles/me");
        guard.doFilterInternal(options, response, chain);
        verify(chain).doFilter(options, response);
    }

    private void authenticate(MockHttpServletRequest request) {
        request.getSession().setAttribute("authUser", 1L);
        request.getSession().setAttribute("authVersion", 0);
        request.getSession().setAttribute("authDeadline", Instant.now().plusSeconds(120));
        when(auth.version(1L)).thenReturn(0);
    }
}
