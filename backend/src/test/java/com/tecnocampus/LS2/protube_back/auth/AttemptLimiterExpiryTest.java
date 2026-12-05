package com.tecnocampus.LS2.protube_back.auth;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.time.Instant;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class AttemptLimiterExpiryTest {
    @SuppressWarnings("unchecked")
    @Test void expiredWindowsAreRemovedWithoutWaitingFifteenMinutes() throws Exception {
        var limiter = new AttemptLimiter();
        limiter.check("expired", 1);
        var attempts = (Map<String, Object>) ReflectionTestUtils.getField(limiter, "attempts");
        var constructor = attempts.get("expired").getClass().getDeclaredConstructor(int.class, Instant.class);
        constructor.setAccessible(true);
        attempts.put("expired", constructor.newInstance(1, Instant.now().minusSeconds(1)));
        assertDoesNotThrow(() -> limiter.check("expired", 1));
        assertEquals(429, assertThrows(AuthFailure.class, () -> limiter.check("expired", 1)).status);
    }

    @SuppressWarnings("unchecked")
    @Test void capacityProtectsMemoryWhileExistingKeysStillWork() {
        var limiter = new AttemptLimiter();
        limiter.check("existing", 3);
        var attempts = (Map<String, Object>) ReflectionTestUtils.getField(limiter, "attempts");
        Object window = attempts.get("existing");
        for (int i = 1; i < 10000; i++) attempts.put("key-" + i, window);
        assertDoesNotThrow(() -> limiter.check("existing", 3));
        assertEquals(429, assertThrows(AuthFailure.class, () -> limiter.check("new-key", 3)).status);
        limiter.clear("key-1");
        assertDoesNotThrow(() -> limiter.check("new-key", 3));
    }
}
