package com.tecnocampus.LS2.protube_back.subscriptions;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import java.time.OffsetDateTime;
import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest(properties = {"spring.flyway.enabled=false", "spring.jpa.hibernate.ddl-auto=create-drop"})
@Import(SubscriptionService.class)
class SubscriptionIntegrationTest {
    @Autowired SubscriptionService service;
    @Autowired Subscriptions subscriptions;
    @Autowired SpringDataUserRepository users;
    UserJpaEntity owner, viewer;
    @BeforeEach void setup() {
        owner = user("channel"); viewer = user("viewer");
    }
    UserJpaEntity user(String name) {
        var now = OffsetDateTime.now();
        return users.saveAndFlush(new UserJpaEntity(null, name, name + "@test.example", "hash", "LOCAL", null, now, now));
    }
    @Test void countsUniqueSubscribersAndPersistsTheListAcrossRequests() {
        assertEquals(0, service.state("channel", null).subscribersCount());
        var first = service.change("channel", viewer.getId(), true);
        assertEquals(1, first.subscribersCount()); assertTrue(first.subscribed()); assertTrue(first.authenticated());
        assertEquals(1, service.change("channel", viewer.getId(), true).subscribersCount());
        var another = user("another");
        assertEquals(2, service.change("channel", another.getId(), true).subscribersCount());
        assertEquals(java.util.List.of("channel"), service.list(viewer.getId()));
        assertTrue(service.state("channel", owner.getId()).ownChannel());
        assertFalse(service.state("channel", null).subscribed());
        assertFalse(service.state("channel", null).authenticated());
        assertEquals(1, service.change("channel", viewer.getId(), false).subscribersCount());
        assertEquals(1, service.change("channel", viewer.getId(), false).subscribersCount());
        assertFalse(service.state("channel", viewer.getId()).subscribed());
        assertTrue(service.list(viewer.getId()).isEmpty());
        assertEquals(1, subscriptions.findAll().size());
    }
    @Test void rejectsOwnChannelMissingChannelAndDeletedAccounts() {
        assertEquals(400, assertThrows(AuthFailure.class, () -> service.change("channel", owner.getId(), true)).status);
        assertEquals(404, assertThrows(AuthFailure.class, () -> service.state("missing", null)).status);
        assertEquals(404, assertThrows(AuthFailure.class, () -> service.change("missing", viewer.getId(), true)).status);
        assertEquals(401, assertThrows(AuthFailure.class, () -> service.change("channel", -1L, true)).status);
        assertEquals(0, service.state("channel", viewer.getId()).subscribersCount());
    }
    @Test void jpaConstructorIsAvailable() { assertNotNull(new Subscription()); }
    @Test void renamingTheChannelPreservesSubscribersAndDeletingAnAccountRemovesItsSubscription() {
        service.change("channel", viewer.getId(), true);
        owner.changeUsername("renamed_channel"); users.saveAndFlush(owner);
        assertEquals(1, service.state("renamed_channel", null).subscribersCount());
        assertEquals(java.util.List.of("renamed_channel"), service.list(viewer.getId()));
        users.delete(viewer); users.flush();
        assertEquals(0, service.state("renamed_channel", null).subscribersCount());
    }
}
