package com.benergy.javamieux;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest
@ActiveProfiles("test")
class DatabaseMigrationTests {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void migratesOnlyTheJavaMieuxSchema() {
        String database = jdbcTemplate.queryForObject("SELECT current_database()", String.class);
        assertThat(database).isEqualTo("java_mieux_test");

        List<String> javaMieuxTables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'java_mieux'",
                String.class);
        assertThat(javaMieuxTables).contains("app_user", "user_profile", "flyway_schema_history");

        List<String> publicTables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' "
                        + "AND table_name IN ('app_user', 'user_profile', 'flyway_schema_history')",
                String.class);
        assertThat(publicTables).isEmpty();
    }

    @Test
    void recordsTheInitialMigration() {
        List<String> versions = jdbcTemplate.queryForList(
                "SELECT version FROM java_mieux.flyway_schema_history "
                        + "WHERE success AND version IS NOT NULL ORDER BY installed_rank",
                String.class);
        assertThat(versions).containsExactly("1");
    }
}
