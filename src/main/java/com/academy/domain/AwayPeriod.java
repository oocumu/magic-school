package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 자리비움 구간. 이 구간은 10분 단위 하루 표와 "머문 시간" 계산에서 빠진다.
 *
 * 역할: DB away_period 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: PresenceService(켜기/끄기), FocusService, TimetableService·StatsAggregator(계산)
 * 누구를 부르나: Member, StudyRoom
 */
@Entity
@Table(name = "away_period")
public class AwayPeriod {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member member;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private StudyRoom room;

    @Column(nullable = false)
    private LocalDateTime startedAt;

    private LocalDateTime endedAt;

    protected AwayPeriod() { }

    public AwayPeriod(Member member, StudyRoom room, LocalDateTime startedAt) {
        this.member = member;
        this.room = room;
        this.startedAt = startedAt;
    }

    public void end(LocalDateTime at) { this.endedAt = at.isBefore(startedAt) ? startedAt : at; }
    public boolean isOpen() { return endedAt == null; }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public StudyRoom getRoom() { return room; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public LocalDateTime getEndedAt() { return endedAt; }
}
