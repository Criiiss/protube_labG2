package com.tecnocampus.LS2.protube_back.subscriptions;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import static org.junit.jupiter.api.Assertions.*;

class SubscriptionMigrationTest {
    @Test void migrationEnforcesUniqueSubscriptionsAndCleansUpDeletedUsers() {
        var jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:subscriptionMigration;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""));
        jdbc.execute("DROP ALL OBJECTS");
        jdbc.execute("CREATE TABLE users (id BIGINT PRIMARY KEY)");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V8__channel_subscriptions.sql")).execute(jdbc.getDataSource());
        jdbc.update("INSERT INTO users VALUES (1), (2)");
        jdbc.update("INSERT INTO channel_subscriptions (subscriber_id, channel_id) VALUES (1, 2)");
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("INSERT INTO channel_subscriptions (subscriber_id, channel_id) VALUES (1, 2)"));
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update("INSERT INTO channel_subscriptions (subscriber_id, channel_id) VALUES (1, 1)"));
        jdbc.update("DELETE FROM users WHERE id = 1");
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM channel_subscriptions", Integer.class));
    }
}
