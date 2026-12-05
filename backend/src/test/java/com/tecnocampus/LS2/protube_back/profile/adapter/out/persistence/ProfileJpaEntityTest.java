package com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence;

import com.tecnocampus.LS2.protube_back.profile.domain.model.PrivacyVisibility;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class ProfileJpaEntityTest {
    @Test
    void associatesProfileWithItsUserAndRefreshesOnlyTheModificationDate() {
        OffsetDateTime previous = OffsetDateTime.parse("2026-01-01T10:00:00Z");
        var user = new UserJpaEntity(3L, "owner", "owner@example.test", "hash", "LOCAL", null, previous, previous);
        var profile = new ProfileJpaEntity(user, "Owner", "avatar", "Bio", "banner", previous,
                PrivacyVisibility.PRIVATE, PrivacyVisibility.PUBLIC);
        assertEquals(3L, profile.getUserId());
        assertSame(user, profile.getUser());
        assertEquals(previous, profile.getUpdatedAt());
        OffsetDateTime before = OffsetDateTime.now(ZoneOffset.UTC);
        profile.onUpdate();
        OffsetDateTime after = OffsetDateTime.now(ZoneOffset.UTC);
        assertTrue(!profile.getUpdatedAt().isBefore(before) && !profile.getUpdatedAt().isAfter(after));
        assertEquals(ZoneOffset.UTC, profile.getUpdatedAt().getOffset());
        assertEquals("Owner", profile.getDisplayName());
        assertEquals("Bio", profile.getBiography());
        assertEquals("avatar", profile.getAvatarUrl());
        assertEquals("banner", profile.getBannerUrl());
        assertEquals(PrivacyVisibility.PRIVATE, profile.getSubscriptionsVisibility());
        assertEquals(PrivacyVisibility.PUBLIC, profile.getLikedVideosVisibility());
    }

    @Test
    void supportsJpaConstructionAndModificationTimestampInitialization() {
        var profile = new ProfileJpaEntity();
        assertNull(profile.getUpdatedAt());
        profile.onUpdate();
        assertNotNull(profile.getUpdatedAt());
        assertEquals(ZoneOffset.UTC, profile.getUpdatedAt().getOffset());
    }
}
