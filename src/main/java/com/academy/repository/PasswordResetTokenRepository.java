package com.academy.repository;

import com.academy.domain.Member;
import com.academy.domain.PasswordResetToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 */
public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {
    Optional<PasswordResetToken> findByTokenHash(String tokenHash);
    long countByMemberAndCreatedAtAfter(Member member, LocalDateTime after);
    List<PasswordResetToken> findByMemberAndUsedAtIsNull(Member member);
}
