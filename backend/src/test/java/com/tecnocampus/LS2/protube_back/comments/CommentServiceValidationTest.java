package com.tecnocampus.LS2.protube_back.comments;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import com.tecnocampus.LS2.protube_back.comments.application.service.CommentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class CommentServiceValidationTest {
    private JdbcTemplate jdbc;
    private CommentService service;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        service = new CommentService(jdbc);
    }

    @Test
    void rejectsUnavailableVideos() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(1L))).thenReturn(0);
        assertThrows(IllegalArgumentException.class, () -> service.createComment(1L, 2L, "hello", null));
    }

    @Test
    void rejectsBlankAndOversizedContent() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(1L))).thenReturn(1);
        assertThrows(IllegalArgumentException.class, () -> service.createComment(1L, 2L, "  ", null));
        assertThrows(IllegalArgumentException.class, () -> service.createComment(1L, 2L, "x".repeat(2001), null));
    }

    @Test
    void rejectsParentFromAnotherVideo() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(1L))).thenReturn(1);
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(9L), eq(1L))).thenReturn(0);
        assertThrows(AuthFailure.class, () -> service.createComment(1L, 2L, "hello", 9L));
    }

    @Test
    void validatesUpdateContentAndOwnership() {
        assertThrows(IllegalArgumentException.class, () -> service.updateComment(1L, 2L, 3L, ""));
        assertThrows(IllegalArgumentException.class, () -> service.updateComment(1L, 2L, 3L, "x".repeat(2001)));
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L))).thenReturn(0);
        assertThrows(IllegalArgumentException.class, () -> service.updateComment(1L, 2L, 3L, "ok"));
    }

    @Test
    void rejectsNonOwnerDeleteAndMissingLikes() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L), eq(3L))).thenReturn(0);
        assertThrows(AuthFailure.class, () -> service.deleteComment(1L, 2L, 3L));
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L))).thenReturn(0);
        assertThrows(AuthFailure.class, () -> service.likeComment(1L, 2L, 3L));
        assertThrows(AuthFailure.class, () -> service.unlikeComment(1L, 2L, 3L));
    }

    @Test
    void rejectsNullVideoCountAndNullContent() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(1L))).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> service.getComments(1L, null));
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(1L))).thenReturn(1);
        assertThrows(IllegalArgumentException.class, () -> service.createComment(1L, 2L, null, null));
        assertThrows(IllegalArgumentException.class, () -> service.updateComment(1L, 2L, 3L, null));
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }

    @Test
    void rejectsNullParentCountAndMissingGeneratedKey() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(1L))).thenReturn(1);
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(9L), eq(1L))).thenReturn(null);
        AuthFailure failure = assertThrows(AuthFailure.class,
                () -> service.createComment(1L, 2L, "hello", 9L));
        assertEquals("parent comment does not belong to the video", failure.getMessage());
        assertThrows(IllegalStateException.class, () -> service.createComment(1L, 2L, "hello", null));
    }

    @Test
    void rejectsMissingCommentAndUnauthorizedEditsWithoutWriting() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L))).thenReturn(null);
        assertThrows(IllegalArgumentException.class, () -> service.updateComment(1L, 2L, 3L, "ok"));
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L))).thenReturn(1);
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L), eq(3L))).thenReturn(null, 0);
        assertThrows(AuthFailure.class, () -> service.updateComment(1L, 2L, 3L, "ok"));
        assertThrows(AuthFailure.class, () -> service.updateComment(1L, 2L, 3L, "ok"));
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }

    @Test
    void handlesMissingOwnershipAndCommentDisappearingBeforeDelete() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L), eq(3L))).thenReturn(null, 1);
        assertThrows(AuthFailure.class, () -> service.deleteComment(1L, 2L, 3L));
        AuthFailure failure = assertThrows(AuthFailure.class, () -> service.deleteComment(1L, 2L, 3L));
        assertEquals("comment not found", failure.getMessage());
    }

    @Test
    void rejectsNullCommentCountBeforeChangingLikes() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(2L), eq(1L))).thenReturn(null);
        assertThrows(AuthFailure.class, () -> service.likeComment(1L, 2L, 3L));
        assertThrows(AuthFailure.class, () -> service.unlikeComment(1L, 2L, 3L));
        verify(jdbc, never()).update(anyString(), any(Object[].class));
    }
}
