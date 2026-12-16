package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 원본 이벤트 로그 (입장/퇴장/집중 시작/집중 종료/응원).
 * 서비스가 사용자의 행동을 그대로 한 줄씩 쌓고,
 * 통계 프로그램(StatsAggregator)이 이 로그를 읽어 가공 테이블을 만든다.
 *
 * 역할: DB event_log 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: EventLogger(저장), StatsAggregator(읽기)
 * 누구를 부르나: Member, StudyRoom, EventType
 */
@Entity
@Table(name = "event_log", indexes = @Index(name = "idx_event_time", columnList = "occurredAt"))
public class EventLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member member;

    @ManyToOne(fetch = FetchType.LAZY)
    private StudyRoom room;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EventType type;

    @Column(nullable = false)
    private LocalDateTime occurredAt;

    /** 부가 정보 (예: 집중 세션 id, 응원 받은 사람 id) */
    private Long refId;

    protected EventLog() { }

    public EventLog(Member member, StudyRoom room, EventType type, LocalDateTime occurredAt, Long refId) {
        this.member = member;
        this.room = room;
        this.type = type;
        this.occurredAt = occurredAt;
        this.refId = refId;
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public StudyRoom getRoom() { return room; }
    public EventType getType() { return type; }
    public LocalDateTime getOccurredAt() { return occurredAt; }
    public Long getRefId() { return refId; }
}
