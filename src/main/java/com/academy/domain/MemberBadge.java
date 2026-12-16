package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * [통계 프로그램이 만드는 테이블] 회원이 얻은 칭호.
 *
 * 역할: DB member_badge 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: StatsAggregator(부여), CastleService(비밀 탐험가), StatsQueryService(읽기)
 * 누구를 부르나: Member, Badge
 */
@Entity
@Table(name = "member_badge",
       uniqueConstraints = @UniqueConstraint(columnNames = {"member_id", "badge"}))
public class MemberBadge {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Badge badge;

    @Column(nullable = false)
    private LocalDateTime earnedAt;

    protected MemberBadge() { }

    public MemberBadge(Member member, Badge badge) {
        this.member = member;
        this.badge = badge;
        this.earnedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public Badge getBadge() { return badge; }
    public LocalDateTime getEarnedAt() { return earnedAt; }
}
