package com.benergy.javamieux.profile;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(schema = "java_mieux", name = "user_profile")
public class UserProfile {

    @Id
    @Column(name = "user_id")
    private Long userId;

    // Unconstrained numeric keeps the stored scale intact so the database check can reject excess decimals.
    @Column(name = "body_weight_kg", columnDefinition = "numeric")
    private BigDecimal bodyWeightKg;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected UserProfile() {
    }

    public UserProfile(Long userId, BigDecimal bodyWeightKg, Instant updatedAt) {
        this.userId = userId;
        this.bodyWeightKg = bodyWeightKg;
        this.updatedAt = updatedAt;
    }

    public Long getUserId() {
        return userId;
    }

    public BigDecimal getBodyWeightKg() {
        return bodyWeightKg;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void updateBodyWeightKg(BigDecimal bodyWeightKg, Instant updatedAt) {
        this.bodyWeightKg = bodyWeightKg;
        this.updatedAt = updatedAt;
    }
}
