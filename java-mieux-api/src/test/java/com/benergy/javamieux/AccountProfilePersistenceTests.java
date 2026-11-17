package com.benergy.javamieux;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.benergy.javamieux.account.UserAccount;
import com.benergy.javamieux.account.UserAccountRepository;
import com.benergy.javamieux.profile.UserProfile;
import com.benergy.javamieux.profile.UserProfileRepository;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AccountProfilePersistenceTests {

    @Autowired
    private UserAccountRepository userAccounts;

    @Autowired
    private UserProfileRepository userProfiles;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void savesAndReloadsAccountAndProfile() {
        UserAccount account = userAccounts.saveAndFlush(
                new UserAccount("persistence-test", "non-secret-hash-fixture"));
        Instant updatedAt = Instant.parse("2026-11-16T20:00:00Z");
        userProfiles.saveAndFlush(new UserProfile(account.getId(), null, updatedAt));
        entityManager.clear();

        UserAccount reloadedAccount = userAccounts.findByUsername("persistence-test").orElseThrow();
        UserProfile reloadedProfile = userProfiles.findById(account.getId()).orElseThrow();

        assertThat(reloadedAccount.getId()).isNotNull();
        assertThat(reloadedAccount.getUsername()).isEqualTo("persistence-test");
        assertThat(reloadedAccount.getPasswordHash()).isEqualTo("non-secret-hash-fixture");
        assertThat(reloadedProfile.getUserId()).isEqualTo(reloadedAccount.getId());
        assertThat(reloadedProfile.getBodyWeightKg()).isNull();
        assertThat(reloadedProfile.getUpdatedAt()).isEqualTo(updatedAt);
    }

    @Test
    void updatesAndClearsBodyweight() {
        UserAccount account = userAccounts.saveAndFlush(
                new UserAccount("bodyweight-test", "non-secret-hash-fixture"));
        userProfiles.saveAndFlush(new UserProfile(account.getId(), null,
                Instant.parse("2026-11-16T20:00:00Z")));
        entityManager.clear();

        UserProfile profile = userProfiles.findById(account.getId()).orElseThrow();
        Instant setAt = Instant.parse("2026-11-16T20:01:00Z");
        profile.updateBodyWeightKg(new BigDecimal("75.5"), setAt);
        userProfiles.saveAndFlush(profile);
        entityManager.clear();

        UserProfile withWeight = userProfiles.findById(account.getId()).orElseThrow();
        assertThat(withWeight.getBodyWeightKg()).isEqualByComparingTo("75.5");
        assertThat(withWeight.getUpdatedAt()).isEqualTo(setAt);

        Instant clearedAt = Instant.parse("2026-11-16T20:02:00Z");
        withWeight.updateBodyWeightKg(null, clearedAt);
        userProfiles.saveAndFlush(withWeight);
        entityManager.clear();

        UserProfile cleared = userProfiles.findById(account.getId()).orElseThrow();
        assertThat(cleared.getBodyWeightKg()).isNull();
        assertThat(cleared.getUpdatedAt()).isEqualTo(clearedAt);
    }

    @Test
    void rejectsDuplicateUsername() {
        userAccounts.saveAndFlush(new UserAccount("duplicate-test", "non-secret-hash-fixture"));

        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO java_mieux.app_user (username, password_hash) VALUES (?, ?)",
                "duplicate-test", "non-secret-hash-fixture"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void rejectsOrphanProfile() {
        assertThatThrownBy(() -> insertProfile(999_999_999L, null))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void rejectsSecondProfileForSameAccount() {
        UserAccount account = userAccounts.saveAndFlush(
                new UserAccount("one-profile-test", "non-secret-hash-fixture"));
        userProfiles.saveAndFlush(new UserProfile(account.getId(), null,
                Instant.parse("2026-11-16T20:00:00Z")));

        assertThatThrownBy(() -> insertProfile(account.getId(), null))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-0.1", "75.55"})
    void rejectsInvalidBodyweight(String bodyWeightKg) {
        UserAccount account = userAccounts.saveAndFlush(
                new UserAccount("invalid-weight-test", "non-secret-hash-fixture"));

        assertThatThrownBy(() -> insertProfile(account.getId(), new BigDecimal(bodyWeightKg)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private void insertProfile(Long userId, BigDecimal bodyWeightKg) {
        jdbcTemplate.update(
                "INSERT INTO java_mieux.user_profile (user_id, body_weight_kg, updated_at) VALUES (?, ?, ?)",
                userId, bodyWeightKg, Timestamp.from(Instant.parse("2026-11-16T20:00:00Z")));
    }
}
