package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 물약 공방 기록: 채집·조합·판매·구매가 일어날 때마다 한 줄 (통계용 원본 데이터).
 *
 * 역할: DB alchemy_log 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: AlchemyService 가 행동마다 저장, StatsAggregator 가 하루치를 읽어 가공
 * 누구를 부르나: Member
 */
@Entity
@Table(name = "alchemy_log", indexes = @Index(columnList = "member_id, createdAt"))
public class AlchemyLog {

    public enum Action { GATHER, BREW, SELL, BUY }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Action action;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private AlchemyItem item;

    @Column(nullable = false)
    private int qty;

    /** 이 행동으로 바뀐 골드 (판매 +, 구매 -, 나머지 0) */
    @Column(nullable = false)
    private int coins;

    @Column(length = 40)
    private String detail;       // 채집 장소 id, 조합 등급 등

    @Column(nullable = false)
    private LocalDateTime createdAt;

    protected AlchemyLog() { }

    public AlchemyLog(Member member, Action action, AlchemyItem item, int qty, int coins, String detail) {
        this.member = member;
        this.action = action;
        this.item = item;
        this.qty = qty;
        this.coins = coins;
        this.detail = detail;
        this.createdAt = LocalDateTime.now();
    }

    /** 시연용 과거 데이터를 만들 때만 사용 (DemoDataInitializer) */
    public AlchemyLog at(LocalDateTime when) { this.createdAt = when; return this; }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public Action getAction() { return action; }
    public AlchemyItem getItem() { return item; }
    public int getQty() { return qty; }
    public int getCoins() { return coins; }
    public String getDetail() { return detail; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
