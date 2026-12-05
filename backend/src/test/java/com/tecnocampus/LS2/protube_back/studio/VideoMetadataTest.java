package com.tecnocampus.LS2.protube_back.studio;
import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.*;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.metadata;
import static org.junit.jupiter.api.Assertions.*;

class VideoMetadataTest {
    @Test void normalizesOptionalFieldsAndRemovesBlankOrDuplicateTags() {
        var m = metadata("title", " Video ", "description", null, "tags", List.of(" one ", "", "one", "two"), "thumbnail", null).validated();
        assertEquals("Video", m.title()); assertEquals("", m.description());
        assertEquals(List.of("one", "two"), m.tags()); assertEquals("auto-1", m.thumbnail());
        assertTrue(metadata("tags", null, "thumbnail", " ").validated().tags().isEmpty());
        assertEquals("custom", metadata("thumbnail", "custom", "language", "en-US").validated().thumbnail());
    }
    @Test void rejectsInvalidMetadataRatherThanPublishingIt() {
        for (Object[] overrides : List.of(
                new Object[]{"title", null}, new Object[]{"title", " "}, new Object[]{"title", "x".repeat(101)},
                new Object[]{"description", "x".repeat(5001)}, new Object[]{"tags", Collections.nCopies(21, "a")},
                new Object[]{"tags", Arrays.asList("a", null)}, new Object[]{"tags", List.of("x".repeat(41))},
                new Object[]{"category", null}, new Object[]{"category", "unknown"},
                new Object[]{"language", null}, new Object[]{"language", "INVALID"}, new Object[]{"visibility", null},
                new Object[]{"thumbnail", "missing"}, new Object[]{"publishAt", Instant.now()},
                new Object[]{"visibility", "PUBLIC", "publishAt", Instant.now(), "draft", true})) {
            assertEquals(400, assertThrows(AuthFailure.class, () -> metadata(overrides).validated()).status, Arrays.toString(overrides));
        }
    }
    @Test void appliesDraftAndScheduledPublicationRulesAtTheBoundary() {
        Instant now = Instant.parse("2030-01-01T00:00:00Z");
        assertTrue(metadata().published(now));
        assertFalse(metadata("draft", true).published(now));
        assertFalse(metadata("visibility", "PUBLIC", "publishAt", now.plusSeconds(1)).validated().published(now));
        assertTrue(metadata("visibility", "PUBLIC", "publishAt", now).validated().published(now));
    }
}
