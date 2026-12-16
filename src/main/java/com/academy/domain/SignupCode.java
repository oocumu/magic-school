package com.academy.domain;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * 입학 추천 코드. 관리자가 직접 발급하고, 이 코드가 있어야만 회원가입을 할 수 있다.
 * (maxUses 번까지 쓸 수 있고, 만료일이 지나거나 관리자가 막으면 더 이상 쓸 수 없다)
 *
 * 역할: DB signup_code 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: SignupCodeService(발급·사용·중지), templates/admin/codes.html(목록 표시)
 * 누구를 부르나: Member(발급한 관리자)
 */
@Entity
@Table(name = "signup_code")
public class SignupCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 16)
    private String code;

    @Column(length = 40)
    private String memo;                 // 누구에게 준 코드인지 관리자용 메모

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member issuer;               // 발급한 관리자

    @Column(nullable = false)
    private int maxUses;

    @Column(nullable = false)
    private int useCount;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime expiresAt;     // null 이면 기한 없음

    @Column(nullable = false)
    private boolean revoked;

    protected SignupCode() { }

    public SignupCode(String code, String memo, Member issuer, int maxUses, LocalDateTime expiresAt) {
        this.code = code;
        this.memo = memo;
        this.issuer = issuer;
        this.maxUses = maxUses;
        this.expiresAt = expiresAt;
        this.createdAt = LocalDateTime.now();
    }

    /** 지금 이 코드로 가입할 수 있는지 */
    public boolean isUsable() {
        return !revoked && useCount < maxUses && (expiresAt == null || expiresAt.isAfter(LocalDateTime.now()));
    }

    /** 화면 표시용 상태 */
    public String getStatus() {
        if (revoked) return "사용 중지";
        if (useCount >= maxUses) return "모두 사용";
        if (expiresAt != null && !expiresAt.isAfter(LocalDateTime.now())) return "기한 만료";
        return "사용 가능";
    }

    public void use() { this.useCount++; }
    public void revoke() { this.revoked = true; }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public String getMemo() { return memo; }
    public Member getIssuer() { return issuer; }
    public int getMaxUses() { return maxUses; }
    public int getUseCount() { return useCount; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getExpiresAt() { return expiresAt; }
    public boolean isRevoked() { return revoked; }
}
