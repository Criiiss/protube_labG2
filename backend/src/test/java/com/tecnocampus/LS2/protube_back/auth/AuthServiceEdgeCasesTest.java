package com.tecnocampus.LS2.protube_back.auth;

import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.*;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AuthServiceEdgeCasesTest {
    private final SpringDataUserRepository users = mock(SpringDataUserRepository.class);
    private final SpringDataProfileRepository profiles = mock(SpringDataProfileRepository.class);
    private final AuthAccounts accounts = mock(AuthAccounts.class);
    private final AuthTokens tokens = mock(AuthTokens.class);
    private final AuthMail mail = mock(AuthMail.class);
    private final EntityManager em = mock(EntityManager.class);
    private final AuthService auth = new AuthService(users, profiles, accounts, tokens, mail, "http://localhost:5173", 13);
    private final String hash = new BCryptPasswordEncoder(4).encode("ValidPass1");

    @BeforeEach void resetMocks() {
        reset(users, profiles, accounts, tokens, mail, em);
        ReflectionTestUtils.setField(auth, "entityManager", em);
    }
    private UserJpaEntity user(String provider, String passwordHash) {
        var now = OffsetDateTime.now();
        return new UserJpaEntity(1L, "test_user", "test@example.com", passwordHash, provider, null, now, now);
    }
    private AuthAccount account(boolean verified) {
        var account = new AuthAccount(); account.userId = 1L; account.emailVerified = verified;
        return account;
    }
    private AuthService.Registration registration(String name, String username, String email) {
        return new AuthService.Registration(name, username, email, "ValidPass1", "ValidPass1", LocalDate.now().minusYears(20), true, "");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"})
    void rejectsMissingOrTooLongDisplayNames(String name) {
        var failure = assertThrows(AuthFailure.class, () -> auth.register(registration(name, "test_user", "test@example.com")));
        assertTrue(failure.fields.containsKey("name"));
        verify(users, never()).saveAndFlush(any());
    }

    @Test void distinguishesMissingInvalidAndDuplicateRegistrationIdentifiers() {
        var missing = assertThrows(AuthFailure.class, () -> auth.register(registration("Test", null, null)));
        assertTrue(missing.fields.keySet().containsAll(List.of("username", "email")));
        var longEmail = assertThrows(AuthFailure.class, () -> auth.register(registration("Test", "test_user", "a".repeat(250) + "@mail.test")));
        assertTrue(longEmail.fields.containsKey("email"));
        when(users.existsByUsernameIgnoreCase("test_user")).thenReturn(true);
        var duplicateUser = assertThrows(AuthFailure.class, () -> auth.register(registration("Test", "test_user", "test@example.com")));
        assertTrue(duplicateUser.fields.containsKey("username"));
        when(users.existsByUsernameIgnoreCase("test_user")).thenReturn(false);
        when(users.existsByEmail("test@example.com")).thenReturn(true);
        var duplicateEmail = assertThrows(AuthFailure.class, () -> auth.register(registration("Test", "test_user", "test@example.com")));
        assertTrue(duplicateEmail.fields.containsKey("email"));
    }

    @Test void rejectsNullPasswordAndAcceptsExactlySeventyTwoBytes() {
        var errors = new HashMap<String, String>();
        AuthService.validatePassword(null, errors);
        assertTrue(errors.containsKey("password"));
        errors.clear();
        AuthService.validatePassword("A1" + "a".repeat(70), errors);
        assertTrue(errors.isEmpty());
    }

    @Test void missingUserNeverCreatesASessionAndProfilesAreOptional() {
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.user(999L)).status);
        when(users.findById(1L)).thenReturn(Optional.of(user("LOCAL", hash)));
        assertEquals("test_user", auth.user(1L).displayName());
        assertNull(auth.user(1L).avatarUrl());
        assertFalse(auth.account(1L).emailVerified());
        assertEquals(-1, auth.version(999L));
    }

    @Test void localLoginRejectsMissingPasswordHashWrongProviderAndMissingAuthAccount() {
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.login(null, null)).status);
        when(users.findByUsernameIgnoreCase("test_user")).thenReturn(Optional.of(user("GOOGLE", hash)));
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.login("test_user", "ValidPass1")).status);
        when(users.findByUsernameIgnoreCase("test_user")).thenReturn(Optional.of(user("LOCAL", null)));
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.login("test_user", null)).status);
        when(users.findByUsernameIgnoreCase("test_user")).thenReturn(Optional.of(user("LOCAL", hash)));
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.login("test_user", "ValidPass1")).status);
        when(accounts.findById(1L)).thenReturn(Optional.of(account(false)));
        assertEquals(403, assertThrows(AuthFailure.class, () -> auth.login("test_user", "ValidPass1")).status);
    }

    @Test void tokenRequestsDoNotSendForMissingGoogleOrAlreadyVerifiedAccounts() {
        auth.requestToken(null, "verify");
        auth.requestToken("unknown@example.com", "verify");
        when(users.findByEmail("test@example.com")).thenReturn(Optional.of(user("GOOGLE", null)));
        auth.requestToken("test@example.com", "reset");
        when(users.findByEmail("test@example.com")).thenReturn(Optional.of(user("LOCAL", hash)));
        auth.requestToken("test@example.com", "verify");
        when(accounts.findById(1L)).thenReturn(Optional.of(account(true)));
        auth.requestToken("test@example.com", "verify");
        verifyNoInteractions(mail);
        auth.requestToken(" TEST@example.com ", "reset");
        verify(mail).send(eq("test@example.com"), contains("contraseña"), contains("/#/reset?token="));
    }

    @Test void resendReplacesPreviousVerificationAndMissingAccountCannotConsumeToken() throws Exception {
        when(users.findByEmail("test@example.com")).thenReturn(Optional.of(user("LOCAL", hash)));
        when(accounts.findById(1L)).thenReturn(Optional.of(account(false)));
        auth.requestToken("test@example.com", "verify");
        verify(tokens).deleteByUserIdAndPurpose(1L, "verify");
        verify(mail).send(eq("test@example.com"), contains("Verifica"), contains("/#/verify?token="));
        var token = new AuthToken(); token.userId = 999L; token.purpose = "reset"; token.expiresAt = OffsetDateTime.now().plusMinutes(1);
        when(tokens.lock(any())).thenReturn(Optional.of(token));
        assertEquals(400, assertThrows(AuthFailure.class, () -> auth.consume(null, "verify", null, null)).status);
        token.purpose = "verify";
        assertEquals(400, assertThrows(AuthFailure.class, () -> auth.consume(null, "verify", null, null)).status);
        verify(tokens, never()).delete(any(AuthToken.class));
    }

    @Test void invalidResetDoesNotConsumeTokenOrChangePassword() {
        var token = new AuthToken(); token.userId = 1L; token.purpose = "reset"; token.expiresAt = OffsetDateTime.now().plusMinutes(1);
        when(tokens.lock(any())).thenReturn(Optional.of(token));
        when(accounts.findById(1L)).thenReturn(Optional.of(account(true)));
        var invalid = assertThrows(AuthFailure.class, () -> auth.consume("raw", "reset", "bad", "different"));
        assertTrue(invalid.fields.keySet().containsAll(List.of("password", "confirmPassword")));
        var weak = assertThrows(AuthFailure.class, () -> auth.consume("raw", "reset", "bad", "bad"));
        assertTrue(weak.fields.containsKey("password"));
        verify(users, never()).save(any());
        verify(tokens, never()).delete(any(AuthToken.class));
    }

    @Test void accountAndPasswordEmailRequireAnExistingLocalUser() {
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.account(99L)).status);
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.sendPasswordReset(99L)).status);
        when(users.findById(1L)).thenReturn(Optional.of(user("GOOGLE", null)));
        assertEquals(400, assertThrows(AuthFailure.class, () -> auth.sendPasswordReset(1L)).status);
        when(users.findById(1L)).thenReturn(Optional.of(user("LOCAL", hash)));
        auth.sendPasswordReset(1L);
        verify(mail).send(eq("test@example.com"), contains("contraseña"), contains("/#/reset?token="));
    }

    @Test void deletingLocalAccountRequiresPasswordAndDeletesOnlyConfirmedUser() {
        assertEquals(401, assertThrows(AuthFailure.class, () -> auth.deleteAccount(99L, "password")).status);
        when(users.findById(1L)).thenReturn(Optional.of(user("LOCAL", hash)));
        assertEquals(400, assertThrows(AuthFailure.class, () -> auth.deleteAccount(1L, null)).status);
        when(users.findById(1L)).thenReturn(Optional.of(user("LOCAL", null)));
        assertEquals(400, assertThrows(AuthFailure.class, () -> auth.deleteAccount(1L, "wrong")).status);
        verifyNoInteractions(em);
        when(users.findById(1L)).thenReturn(Optional.of(user("LOCAL", hash)));
        var query = mock(Query.class);
        when(em.createNativeQuery(anyString())).thenReturn(query);
        when(query.setParameter(eq(1), eq(1L))).thenReturn(query);
        auth.deleteAccount(1L, "ValidPass1");
        verify(query, times(4)).executeUpdate();
        verify(query, times(4)).setParameter(1, 1L);
    }

    @Test void deletingGoogleAccountRequiresUsernameRatherThanPassword() {
        when(users.findById(1L)).thenReturn(Optional.of(user("GOOGLE", null)));
        var invalid = assertThrows(AuthFailure.class, () -> auth.deleteAccount(1L, "wrong"));
        assertTrue(invalid.fields.get("confirmation").contains("usuario"));
        var query = mock(Query.class);
        when(em.createNativeQuery(anyString())).thenReturn(query);
        when(query.setParameter(eq(1), eq(1L))).thenReturn(query);
        auth.deleteAccount(1L, " TEST_USER ");
        verify(query, times(4)).executeUpdate();
    }
}
