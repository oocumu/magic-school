package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 비밀번호 재설정 링크 한 장.
 *
 * 역할: "비밀번호를 잊으셨나요?" 로 만든 재설정 링크(토큰)의 기록. 토큰 원문은 저장하지 않고 SHA-256 해시만 저장.
 * 누가 부르나: PasswordResetService (만들기·확인·사용 처리)
 * 누구를 부르나: Member (누구의 링크인지)
 */
@Entity
@Table(name = "password_reset_token")
public class PasswordResetToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    /** 토큰 원문의 SHA-256 (hex 64글자). DB 가 새어도 링크를 만들 수 없게 */
    @Column(nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime expiresAt;

    private LocalDateTime usedAt;     // 사용했거나 무효로 만든 시각 (null 이면 아직 유효)

    protected PasswordResetToken() { }

    public PasswordResetToken(Member member, String tokenHash, LocalDateTime createdAt, LocalDateTime expiresAt) {
        this.member = member;
        this.tokenHash = tokenHash;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
    }

    public boolean isUsable(LocalDateTime now) { return usedAt == null && now.isBefore(expiresAt); }
    public void markUsed(LocalDateTime now) { if (usedAt == null) usedAt = now; }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public String getTokenHash() { return tokenHash; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getExpiresAt() { return expiresAt; }
    public LocalDateTime getUsedAt() { return usedAt; }
}
