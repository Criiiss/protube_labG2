package com.tecnocampus.LS2.protube_back.studio;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;

final class StudioTestData {
    static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();
    static VideoMetadata metadata(Object... overrides) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("title", "Test video"); values.put("description", "Details");
        values.put("tags", List.of("test")); values.put("category", "music"); values.put("language", "es");
        values.put("ageRestricted", false); values.put("commentsAllowed", true); values.put("visibility", "PRIVATE");
        values.put("publishAt", null); values.put("draft", false); values.put("thumbnail", "auto-1");
        for (int i = 0; i < overrides.length; i += 2) values.put((String) overrides[i], overrides[i + 1]);
        return JSON.convertValue(values, VideoMetadata.class);
    }
    static StudioVideo video(VideoMetadata metadata) throws Exception {
        var video = new StudioVideo();
        video.id = UUID.randomUUID().toString(); video.ownerId = 1L; video.filename = "clip.mp4";
        video.checksum = "a".repeat(64); video.totalBytes = 4;
        video.status = StudioVideo.Status.UPLOADING; video.createdAt = Instant.parse("2026-01-01T12:00:00Z");
        video.metadata = JSON.writeValueAsString(metadata);
        return video;
    }
}
