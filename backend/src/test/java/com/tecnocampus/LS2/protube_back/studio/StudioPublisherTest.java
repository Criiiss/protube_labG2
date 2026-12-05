package com.tecnocampus.LS2.protube_back.studio;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.*;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class StudioPublisherTest {
    JdbcTemplate jdbc=mock(JdbcTemplate.class);
    StudioPublisher publisher=new StudioPublisher(jdbc);

    void tables(String... names) throws Exception {
        var connection=mock(Connection.class); var metadata=mock(DatabaseMetaData.class); var rows=mock(ResultSet.class);
        when(connection.getMetaData()).thenReturn(metadata);
        when(metadata.getTables(any(),any(),anyString(),any(String[].class))).thenReturn(rows);
        var iterator=Arrays.asList(names).iterator();
        when(rows.next()).thenAnswer(call -> iterator.hasNext());
        when(rows.getString("TABLE_NAME")).thenAnswer(call -> iterator.next());
        when(jdbc.execute(org.mockito.ArgumentMatchers.<ConnectionCallback<Boolean>>any()))
                .thenAnswer(call -> ((ConnectionCallback<?>)call.getArgument(0)).doInConnection(connection));
    }
    @BeforeEach void values() {
        when(jdbc.queryForObject(anyString(),eq(Long.class),any(Object[].class))).thenReturn(42L);
    }

    @Test void noPublicRowsAreCreatedForIncompleteUploadsOrMissingSchema() throws Exception {
        var video=video(metadata()); publisher.sync(video,metadata(),Instant.now()); verifyNoInteractions(jdbc);
        tables("users","OTHER");
        video.status=StudioVideo.Status.READY; publisher.sync(video,metadata(),Instant.now());
        assertEquals(0,publisher.publishDue(Instant.now()));
        verify(jdbc,never()).queryForObject(anyString(),eq(Long.class),any(Object[].class));
        verify(jdbc,times(1)).execute(org.mockito.ArgumentMatchers.<ConnectionCallback<Boolean>>any());
    }
    @Test void deletionIsScopedToTheOwnerAndRefreshesTheSearchAfterCommit() throws Exception {
        publisher.remove(null, 1L); verifyNoInteractions(jdbc);
        tables("users"); publisher.remove(42L, 1L);
        verify(jdbc, never()).update(startsWith("DELETE FROM videos"), any(Object[].class));
        reset(jdbc);
        var events = mock(org.springframework.context.ApplicationEventPublisher.class);
        publisher = new StudioPublisher(jdbc, events);
        tables("videos"); publisher.remove(42L, 1L);
        verify(jdbc).update("DELETE FROM videos WHERE id = ? AND owner_id = ?", 42L, 1L);
        verify(events).publishEvent(new StudioPublisher.VideoDeleted(42L));
        var indexer = mock(com.tecnocampus.LS2.protube_back.search.SearchIndexer.class);
        new StudioSearchCleanup(indexer).deleted(new StudioPublisher.VideoDeleted(42L));
        verify(indexer).reindex();
    }

    @Test void publishesNewReadyRowsAndNormalizesTagsAndCategoryAssociations() throws Exception {
        tables("users","VIDEOS"); var video=video(metadata()); video.status=StudioVideo.Status.READY;
        var data=metadata("visibility","PUBLIC","tags",Arrays.asList(" One ","one",null," ","TWO"));
        publisher.sync(video,data,Instant.now()); assertEquals(42L,video.videoId);
        verify(jdbc).update("INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO NOTHING","one");
        verify(jdbc).update("INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO NOTHING","two");
        verify(jdbc).update("INSERT INTO categories (name) VALUES (?) ON CONFLICT (name) DO NOTHING","music");
        var insert=mockingDetails(jdbc).getInvocations().stream().filter(call -> call.getMethod().getName().equals("queryForObject")
                && call.getArgument(0,String.class).contains("RETURNING")).findFirst().orElseThrow();
        Object[] args=(Object[])insert.getRawArguments()[2];
        assertEquals(1L,args[0]); assertEquals("PUBLIC",args[7]); assertEquals("PUBLISHED",args[8]);
        assertEquals("/api/studio/play/"+video.id+"/720.mp4",args[3]);
    }

    @Test void updatesExistingRowsForDraftScheduledAndDueDatesWithoutCreatingAnotherRow() throws Exception {
        tables("videos"); var video=video(metadata()); video.status=StudioVideo.Status.READY; video.videoId=9L;
        Instant now=Instant.parse("2030-01-01T00:00:00Z");
        for (VideoMetadata data : List.of(metadata("draft",true,"category","all","tags",null),
                metadata("visibility","PUBLIC","publishAt",now.plusSeconds(10),"category",null),
                metadata("visibility","PUBLIC","publishAt",now))) publisher.sync(video,data,now);
        var updates=mockingDetails(jdbc).getInvocations().stream().filter(call -> call.getMethod().getName().equals("update")
                && call.getArgument(0,String.class).contains("UPDATE videos SET title")).toList();
        assertEquals(List.of("DRAFT","SCHEDULED","PUBLISHED"),updates.stream().map(call -> ((Object[])call.getRawArguments()[1])[5]).toList());
        when(jdbc.update(startsWith("UPDATE videos SET status"),any(Object[].class))).thenReturn(2);
        assertEquals(2,publisher.publishDue(now)); assertEquals(9L,video.videoId);
    }
}
