package com.academy.repository;

import com.academy.domain.Member;
import com.academy.domain.PasswordResetToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * 역할: password_reset_token 테이블 창구 (해시로 찾기, 최근 요청 수 세기, 남은 링크 찾기).
 * 누가 부르나: PasswordResetService
 * 누구를 부르나: SQLite 의 password_reset_token 테이블
 */
public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {
    Optional<PasswordResetToken> findByTokenHash(String tokenHash);
    long countByMemberAndCreatedAtAfter(Member member, LocalDateTime after);
    List<PasswordResetToken> findByMemberAndUsedAtIsNull(Member member);
}
