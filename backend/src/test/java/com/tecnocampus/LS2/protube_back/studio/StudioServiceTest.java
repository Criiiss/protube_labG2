package com.tecnocampus.LS2.protube_back.studio;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tecnocampus.LS2.protube_back.auth.*;
import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class StudioServiceTest {
    @TempDir Path temp;
    StudioVideos videos;
    StudioStorage storage;
    AuthAccounts accounts;
    SpringDataUserRepository users;
    StudioPublisher publisher;
    StudioService studio;
    Map<String, StudioVideo> records;
    @BeforeEach void setup() {
        videos = mock(StudioVideos.class); accounts = mock(AuthAccounts.class);
        users = mock(SpringDataUserRepository.class); publisher = mock(StudioPublisher.class);
        storage = new StudioStorage(temp.resolve("media").toString(), temp.resolve("private").toString());
        studio = new StudioService(videos, storage, accounts, users, JSON, publisher, 100, 30);
        records = new HashMap<>();
        when(videos.save(any())).thenAnswer(call -> { StudioVideo v = call.getArgument(0); records.put(v.id,v); return v; });
        when(videos.lock(any())).thenAnswer(call -> Optional.ofNullable(records.get(call.getArgument(0))));
        when(videos.findById(any())).thenAnswer(call -> Optional.ofNullable(records.get(call.getArgument(0))));
    }
    StudioVideo record(VideoMetadata metadata) throws Exception {
        var v = video(metadata); records.put(v.id,v); return v;
    }
    StudioService.Start start(String filename, long bytes, String hash, VideoMetadata metadata) {
        return new StudioService.Start(filename,bytes,hash,metadata);
    }
    @Test void onlyOwnerCanDeleteAndProcessingJobsCannotBeRemoved() throws Exception {
        var v = record(metadata()); v.status = StudioVideo.Status.READY; v.videoId = 42L;
        storage.append(v.id, 0, new byte[]{1, 2});
        assertEquals(403, assertThrows(AuthFailure.class, () -> studio.delete(2L, v.id)).status);
        v.status = StudioVideo.Status.PROCESSING;
        assertEquals(409, assertThrows(AuthFailure.class, () -> studio.delete(1L, v.id)).status);
        verify(videos, never()).delete(any(StudioVideo.class));
        v.status = StudioVideo.Status.READY;
        studio.delete(1L, v.id);
        verify(publisher).remove(42L, 1L); verify(videos).delete(v);
        assertFalse(Files.exists(storage.directory(v.id)));
    }
    @Test void doesNotRemoveFilesBeforeDatabaseCommitOrAfterFailure() throws Exception {
        var v = record(metadata()); storage.append(v.id, 0, new byte[]{1});
        org.springframework.transaction.support.TransactionSynchronizationManager.initSynchronization();
        try {
            studio.delete(1L, v.id);
            assertTrue(Files.exists(storage.source(v.id)));
            org.springframework.transaction.support.TransactionSynchronizationManager.getSynchronizations().forEach(sync -> sync.afterCommit());
            assertFalse(Files.exists(storage.source(v.id)));
        } finally { org.springframework.transaction.support.TransactionSynchronizationManager.clearSynchronization(); }
        storage.append(v.id, 0, new byte[]{1});
        doThrow(new IllegalStateException("Database unavailable")).when(publisher).remove(null, 1L);
        assertThrows(IllegalStateException.class, () -> studio.delete(1L, v.id));
        assertTrue(Files.exists(storage.source(v.id)));
    }
    @Test void failedFileCleanupDoesNotRestoreADeletedVideo() throws Exception {
        var v = record(metadata());
        var brokenStorage = mock(StudioStorage.class);
        doThrow(new java.io.IOException("disk unavailable")).when(brokenStorage).remove(v.id);
        var service = new StudioService(videos, brokenStorage, accounts, users, JSON, publisher, 100, 30);
        assertDoesNotThrow(() -> service.delete(1L, v.id));
        verify(videos).delete(v);
    }
    @Test void validatesUploadContractAndResumesExistingFiles() throws Exception {
        var metadata = metadata();
        for (String filename : Arrays.asList(null, "x".repeat(256), "bad.avi", "../clip.mp4", "folder\\clip.mov")) {
            assertEquals(400, assertThrows(AuthFailure.class, () -> studio.start(1L,start(filename,4,"a".repeat(64),metadata))).status);
        }
        for (long bytes : new long[]{0,-1,101}) assertThrows(AuthFailure.class, () -> studio.start(1L,start("clip.mp4",bytes,"a".repeat(64),metadata)));
        for (String hash : Arrays.asList(null,"bad")) assertThrows(AuthFailure.class, () -> studio.start(1L,start("clip.mp4",4,hash,metadata)));
        assertThrows(AuthFailure.class, () -> studio.start(1L,start("clip.mp4",4,"a".repeat(64),null)));
        assertThrows(AuthFailure.class, () -> studio.start(1L,start("clip.mp4",4,"a".repeat(64),metadata("thumbnail","custom"))));
        var request = start("CLIP.MOV",4,"a".repeat(64),metadata);
        var created = studio.start(1L,request);
        assertEquals("CLIP.MOV",created.filename()); assertEquals(0,created.receivedBytes());
        var v = records.get(created.id()); v.receivedBytes = 2;
        when(videos.findFirstByOwnerIdAndChecksumAndStatus(1L,v.checksum,StudioVideo.Status.UPLOADING)).thenReturn(Optional.of(v));
        assertEquals(2,studio.start(1L,request).receivedBytes());
        assertNotEquals(v.id,studio.start(1L,start("CLIP.MOV",5,v.checksum,metadata)).id());
        assertEquals(30,studio.limits().maxSeconds());
    }
    @Test void checksOwnershipAndReturnsOnlyOwnedList() throws Exception {
        var v = record(metadata());
        assertEquals(404,assertThrows(AuthFailure.class, () -> studio.get(1L,"missing")).status);
        assertEquals(403,assertThrows(AuthFailure.class, () -> studio.get(2L,v.id)).status);
        assertEquals(403,assertThrows(AuthFailure.class, () -> studio.edit(2L,v.id,metadata())).status);
        when(videos.findByOwnerIdAndStatusNotOrderByCreatedAtDesc(1L,StudioVideo.Status.CANCELLED)).thenReturn(List.of(v));
        assertEquals(v.id,studio.list(1L).getFirst().id()); assertEquals(v.id,studio.get(1L,v.id).id());
    }
    @Test void acceptsChunksOnceAndQueuesOnlyCompleteUploads() throws Exception {
        var v = record(metadata());
        assertThrows(AuthFailure.class, () -> studio.chunk(1L,v.id,1,new byte[]{1}));
        assertThrows(AuthFailure.class, () -> studio.chunk(1L,v.id,0,new byte[0]));
        assertThrows(AuthFailure.class, () -> studio.chunk(1L,v.id,0,new byte[StudioService.CHUNK_SIZE+1]));
        assertThrows(AuthFailure.class, () -> studio.chunk(1L,v.id,0,new byte[5]));
        studio.chunk(1L,v.id,0,new byte[]{1,2});
        assertEquals(2,v.receivedBytes); assertThrows(AuthFailure.class, () -> studio.finish(1L,v.id));
        studio.chunk(1L,v.id,2,new byte[]{3,4});
        assertArrayEquals(new byte[]{1,2,3,4},Files.readAllBytes(storage.source(v.id)));
        assertEquals(StudioVideo.Status.QUEUED,studio.finish(1L,v.id).status());
        for (var status : List.of(StudioVideo.Status.QUEUED,StudioVideo.Status.PROCESSING,StudioVideo.Status.READY)) {
            v.status=status; assertEquals(status,studio.finish(1L,v.id).status());
        }
        assertThrows(AuthFailure.class, () -> studio.chunk(1L,v.id,4,new byte[]{5}));
    }
    @Test void cancellationRemovesBytesButDoesNotDeleteAlreadyReadyVideos() throws Exception {
        var v = record(metadata()); storage.append(v.id,0,new byte[]{1});
        studio.cancel(1L,v.id); assertEquals(StudioVideo.Status.CANCELLED,v.status);
        assertFalse(Files.exists(storage.source(v.id))); studio.cancel(1L,v.id);
        for (var status : List.of(StudioVideo.Status.PROCESSING,StudioVideo.Status.READY)) {
            v.status=status; assertEquals(409,assertThrows(AuthFailure.class, () -> studio.cancel(1L,v.id)).status);
        }
    }
    @Test void editsSynchronizePublicationAndCustomThumbnailsMustExist() throws Exception {
        var v = record(metadata());
        assertThrows(AuthFailure.class, () -> studio.edit(1L,v.id,metadata("thumbnail","custom")));
        assertThrows(AuthFailure.class, () -> studio.thumbnail(1L,v.id,new byte[0]));
        assertThrows(AuthFailure.class, () -> studio.thumbnail(1L,v.id,new byte[StudioService.IMAGE_SIZE+1]));
        studio.thumbnail(1L,v.id,StudioStorageTest.image(640,360,"png"));
        assertTrue(studio.get(1L,v.id).thumbnails().contains("custom"));
        assertEquals("custom",studio.edit(1L,v.id,metadata("thumbnail","custom")).metadata().thumbnail());
        verify(publisher).sync(eq(v),any(),any());
        studio.publish(v); verify(publisher,times(2)).sync(eq(v),any(),any());
        assertTrue(studio.preview(1L,v.id,"custom.jpg").exists());
        assertThrows(AuthFailure.class, () -> studio.preview(1L,v.id,"auto-1.jpg"));
        assertThrows(AuthFailure.class, () -> studio.preview(1L,v.id,"../source.upload"));
        v.status=StudioVideo.Status.CANCELLED;
        assertThrows(AuthFailure.class, () -> studio.thumbnail(1L,v.id,new byte[]{1}));
        assertThrows(AuthFailure.class, () -> studio.edit(1L,v.id,metadata()));
        assertThrows(AuthFailure.class, () -> studio.preview(1L,v.id,"custom.jpg"));
    }
    @Test void publicFilesAreWhitelistedAndReadyPreviewsExist() throws Exception {
        var v = record(metadata("visibility","PUBLIC")); v.status=StudioVideo.Status.READY;
        v.videoId=42L; v.duration=12;
        Files.createDirectories(storage.directory(v.id));
        Files.write(storage.directory(v.id).resolve("auto-1.jpg"),new byte[]{1});
        Files.write(storage.directory(v.id).resolve("360.mp4"),new byte[]{1,2});
        assertEquals(42L,studio.playback(null,v.id).videoId());
        assertEquals("Canal",studio.playback(null,v.id).channel());
        var now=OffsetDateTime.now();
        when(users.findById(1L)).thenReturn(Optional.of(new UserJpaEntity(1L,"creator","a@b.c",null,"GOOGLE",null,now,now)));
        assertEquals("creator",studio.playback(1L,v.id).channel());
        assertTrue(studio.publicFile(null,v.id,"thumbnail").exists()); assertTrue(studio.publicFile(null,v.id,"360.mp4").exists());
        assertTrue(studio.preview(1L,v.id,"auto-1.jpg").exists());
        assertThrows(AuthFailure.class, () -> studio.publicFile(null,v.id,"source.upload"));
        assertThrows(AuthFailure.class, () -> studio.publicFile(null,v.id,"720.mp4"));
        assertEquals(3,studio.get(1L,v.id).thumbnails().size());
    }
    @Test void visibilitySchedulingAndAgeAreEnforcedOnDirectLinks() throws Exception {
        var v = record(metadata()); v.status=StudioVideo.Status.READY;
        assertThrows(AuthFailure.class, () -> studio.playback(null,"missing"));
        assertThrows(AuthFailure.class, () -> studio.playback(null,v.id));
        assertEquals(v.id,studio.playback(1L,v.id).id());
        studio.edit(1L,v.id,metadata("visibility","PUBLIC","publishAt",Instant.now().plusSeconds(120)));
        assertThrows(AuthFailure.class, () -> studio.playback(2L,v.id));
        studio.edit(1L,v.id,metadata("visibility","PUBLIC","draft",true));
        assertThrows(AuthFailure.class, () -> studio.playback(2L,v.id));
        studio.edit(1L,v.id,metadata("visibility","UNLISTED","ageRestricted",true));
        assertThrows(AuthFailure.class, () -> studio.playback(null,v.id));
        assertThrows(AuthFailure.class, () -> studio.playback(2L,v.id));
        var account=new AuthAccount(); account.userId=2L;
        when(accounts.findById(2L)).thenReturn(Optional.of(account));
        assertThrows(AuthFailure.class, () -> studio.playback(2L,v.id));
        account.birthDate=LocalDate.now().minusYears(17);
        assertThrows(AuthFailure.class, () -> studio.playback(2L,v.id));
        account.birthDate=LocalDate.now().minusYears(18);
        assertEquals(v.id,studio.playback(2L,v.id).id());
        v.status=StudioVideo.Status.PROCESSING;
        assertThrows(AuthFailure.class, () -> studio.playback(1L,v.id));
    }
    @Test void rejectsPastSchedulesButPreservesThePublicationDateWhenEditingAnAlreadyPublishedVideo() throws Exception {
        Instant past = Instant.parse("2000-01-01T00:00:00Z");
        var expired = metadata("visibility", "PUBLIC", "publishAt", past);
        assertEquals(400, assertThrows(AuthFailure.class,
                () -> studio.start(1L, start("clip.mp4", 4, "a".repeat(64), expired))).status);
        var v = record(metadata()); v.status = StudioVideo.Status.READY;
        assertEquals(400, assertThrows(AuthFailure.class, () -> studio.edit(1L, v.id, expired)).status);
        v.metadata = JSON.writeValueAsString(expired);
        var preserved = studio.edit(1L, v.id, metadata("title", "Updated title", "visibility", "PUBLIC", "publishAt", past));
        assertEquals(past, preserved.metadata().publishAt());
        assertEquals("Updated title", preserved.metadata().title());
        assertThrows(AuthFailure.class, () -> studio.edit(1L, v.id,
                metadata("visibility", "PUBLIC", "publishAt", past.plusSeconds(1))));
        assertNull(studio.edit(1L, v.id, metadata("visibility", "PUBLIC")).metadata().publishAt());
    }

    @Test void draftsRemainPrivateAcrossUploadAndLaterEditing() throws Exception {
        var initial = studio.start(1L, start("clip.mp4", 4, "a".repeat(64), metadata("visibility", "PUBLIC", "draft", true)));
        assertEquals(VideoMetadata.Visibility.PRIVATE, initial.metadata().visibility());
        assertTrue(initial.metadata().draft());
        var edited = studio.edit(1L, initial.id(), metadata("description", "Saved work", "visibility", "UNLISTED", "draft", true));
        assertEquals(VideoMetadata.Visibility.PRIVATE, edited.metadata().visibility());
        assertEquals("Saved work", studio.get(1L, initial.id()).metadata().description());
        var released = studio.edit(1L, initial.id(), metadata("visibility", "PUBLIC", "draft", false));
        assertFalse(released.metadata().draft());
        assertEquals(VideoMetadata.Visibility.PUBLIC, released.metadata().visibility());
    }

    @Test void corruptMetadataAndSerializationErrorsNeverBecomeValidUploads() throws Exception {
        var v=record(metadata()); v.metadata="invalid JSON";
        assertThrows(IllegalStateException.class, () -> studio.get(1L,v.id));
        var json=mock(ObjectMapper.class);
        when(json.writeValueAsString(any())).thenThrow(new JsonProcessingException("broken") {});
        var broken=new StudioService(videos,storage,accounts,users,json,publisher,100,30);
        assertThrows(IllegalStateException.class, () -> broken.start(1L,start("clip.mp4",4,"a".repeat(64),metadata())));
    }
}
