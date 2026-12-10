package com.tecnocampus.LS2.protube_back.profile;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class ProfileImagesMigrationTest {
    @Test
    void avatarAndBannerAcceptImagesLongerThan500Characters() {
        var jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:profileImages;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""));
        jdbc.execute("DROP ALL OBJECTS");
        jdbc.execute("CREATE TABLE user_profiles (user_id BIGINT PRIMARY KEY, avatar_url VARCHAR(500), banner_url VARCHAR(500))");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V10__profile_images_as_text.sql")).execute(jdbc.getDataSource());
        String image = "data:image/png;base64," + "A".repeat(200_000);
        jdbc.update("INSERT INTO user_profiles (user_id, avatar_url, banner_url) VALUES (1, ?, ?)", image, image);
        assertEquals(image.length(), jdbc.queryForObject("SELECT LENGTH(avatar_url) FROM user_profiles WHERE user_id = 1", Integer.class));
        assertEquals(image.length(), jdbc.queryForObject("SELECT LENGTH(banner_url) FROM user_profiles WHERE user_id = 1", Integer.class));
    }
}
