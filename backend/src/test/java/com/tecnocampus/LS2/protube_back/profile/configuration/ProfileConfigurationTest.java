package com.tecnocampus.LS2.protube_back.profile.configuration;

import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.time.ZoneOffset;
import static org.junit.jupiter.api.Assertions.*;

class ProfileConfigurationTest {
    @Test
    void providesAWorkingValidatorAndUtcClock() {
        var configuration = new ProfileConfiguration();
        var validator = configuration.profileValidator();
        assertEquals("owner_name", validator.normalizeUsername(" OWNER_NAME "));
        assertThrows(IllegalArgumentException.class, () -> validator.validateDisplayName(" "));
        var clock = configuration.clock();
        Instant before = Instant.now();
        Instant now = clock.instant();
        Instant after = Instant.now();
        assertEquals(ZoneOffset.UTC, clock.getZone());
        assertFalse(now.isBefore(before));
        assertFalse(now.isAfter(after));
    }
}
