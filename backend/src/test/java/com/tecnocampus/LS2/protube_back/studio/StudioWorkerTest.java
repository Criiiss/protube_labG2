package com.tecnocampus.LS2.protube_back.studio;
import org.junit.jupiter.api.*;
import org.springframework.transaction.support.*;
import org.springframework.transaction.*;
import java.io.IOException;
import java.util.Optional;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class StudioWorkerTest {
    StudioVideos videos=mock(StudioVideos.class);
    VideoProcessor processor=mock(VideoProcessor.class);
    StudioService studio=mock(StudioService.class);
    StudioPublisher publisher=mock(StudioPublisher.class);
    PlatformTransactionManager transactions=mock(PlatformTransactionManager.class);
    StudioWorker worker;
    @BeforeEach void setup() {
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        worker=new StudioWorker(videos,processor,new TransactionTemplate(transactions),studio,publisher);
    }
    void queue(StudioVideo video) {
        video.status=StudioVideo.Status.QUEUED;
        when(videos.findFirstByStatusOrderByCreatedAtAsc(StudioVideo.Status.QUEUED)).thenReturn(Optional.of(video));
        when(videos.lock(video.id)).thenReturn(Optional.of(video));
    }
    @AfterEach void clearInterrupt() { Thread.interrupted(); }
    @Test void startupRecoversInterruptedJobsAndProcessesOnlyQueuedWork() throws Exception {
        worker.processNext(); verifyNoInteractions(videos);
        worker.recover(); verify(videos).recover(StudioVideo.Status.PROCESSING,StudioVideo.Status.QUEUED);
        worker.processNext(); verifyNoInteractions(processor);
        var video=video(metadata()); queue(video);
        when(processor.process(video)).thenReturn(12.5);
        worker.processNext();
        assertEquals(StudioVideo.Status.READY,video.status); assertEquals(12.5,video.duration);
        assertNull(video.failure); assertNotNull(video.finishedAt); verify(studio).publish(video);
        worker.publishScheduled(); verify(publisher).publishDue(any());
    }
    @Test void respectsCancellationBetweenQueueSelectionAndLock() throws Exception {
        worker.recover(); var video=video(metadata()); queue(video);
        video.status=StudioVideo.Status.CANCELLED; worker.processNext(); verifyNoInteractions(processor);
        when(videos.lock(video.id)).thenReturn(Optional.empty()); worker.processNext(); verifyNoInteractions(processor);
    }
    @Test void invalidVideoIsNotMarkedReadyAndKeepsClearFailure() throws Exception {
        worker.recover(); var video=video(metadata()); queue(video);
        when(processor.process(video)).thenThrow(new VideoProcessor.InvalidVideo("Invalid source"));
        worker.processNext(); assertEquals(StudioVideo.Status.ERROR,video.status);
        assertEquals("Invalid source",video.failure); assertNotNull(video.finishedAt);
    }
    @Test void unexpectedFailureUsesGenericMessageAndInterruptedWorkerCanRecoverLater() throws Exception {
        worker.recover(); var video=video(metadata()); queue(video);
        when(processor.process(video)).thenThrow(new IOException("internal details"));
        worker.processNext(); assertEquals(StudioVideo.Status.ERROR,video.status);
        assertFalse(video.failure.contains("internal details"));
        queue(video); doThrow(new InterruptedException()).when(processor).process(video);
        worker.processNext(); assertTrue(Thread.currentThread().isInterrupted());
        assertEquals(StudioVideo.Status.PROCESSING,video.status);
        verify(studio,times(1)).publish(video);
    }
    @Test void deletedJobDuringProcessingDoesNotGetRecreated() throws Exception {
        worker.recover(); var video=video(metadata()); queue(video);
        when(videos.lock(video.id)).thenReturn(Optional.of(video),Optional.empty());
        when(processor.process(video)).thenReturn(2.0); worker.processNext();
        verifyNoInteractions(studio);
    }
}
