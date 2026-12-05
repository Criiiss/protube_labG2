package com.tecnocampus.LS2.protube_back.studio;

import com.tecnocampus.LS2.protube_back.search.SearchIndexer;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class StudioSearchCleanup {
    private final SearchIndexer indexer;
    public StudioSearchCleanup(SearchIndexer indexer) { this.indexer = indexer; }
    @TransactionalEventListener
    public void deleted(StudioPublisher.VideoDeleted event) { indexer.reindex(); }
}
