package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 누가 어떤 비밀을 언제 찾았는지 (회원 + 비밀 하나에 한 줄).
 *
 * 역할: DB secret_discovery 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: CastleService.discover(), StatsAggregator(물약 경제 통계)
 * 누구를 부르나: Member, CastleSecret
 */
@Entity
@Table(name = "secret_discovery",
       uniqueConstraints = @UniqueConstraint(columnNames = {"member_id", "secret_key"}))
public class SecretDiscovery {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Enumerated(EnumType.STRING)
    @Column(name = "secret_key", nullable = false, length = 20)
    private CastleSecret secretKey;

    @Column(nullable = false)
    private LocalDateTime discoveredAt;

    protected SecretDiscovery() { }

    public SecretDiscovery(Member member, CastleSecret secretKey) {
        this.member = member;
        this.secretKey = secretKey;
        this.discoveredAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public CastleSecret getSecretKey() { return secretKey; }
    /** 시연용 과거 데이터를 만들 때만 사용 (DemoDataInitializer) */
    public SecretDiscovery at(LocalDateTime when) { this.discoveredAt = when; return this; }

    public LocalDateTime getDiscoveredAt() { return discoveredAt; }
}
