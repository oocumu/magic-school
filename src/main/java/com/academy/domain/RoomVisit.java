package com.academy.domain;

import jakarta.persistence.*;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * 입장~퇴장 한 번의 방문. leftAt 이 null 이면 "지금 방에 있음".
 * lastSeenAt 은 브라우저가 30초마다 보내는 heartbeat 로 갱신된다.
 *
 * 역할: DB room_visit 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: PresenceService(입장·heartbeat·퇴장), StatsAggregator·TimetableService(계산)
 * 누구를 부르나: Member, StudyRoom
 */
@Entity
@Table(name = "room_visit")
public class RoomVisit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member member;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private StudyRoom room;

    @Column(nullable = false)
    private LocalDateTime enteredAt;

    @Column(nullable = false)
    private LocalDateTime lastSeenAt;

    private LocalDateTime leftAt;

    protected RoomVisit() { }

    public RoomVisit(Member member, StudyRoom room, LocalDateTime now) {
        this.member = member;
        this.room = room;
        this.enteredAt = now;
        this.lastSeenAt = now;
    }

    public void touch(LocalDateTime now) { this.lastSeenAt = now; }
    public void leave(LocalDateTime at) { this.leftAt = at; }
    public boolean isActive() { return leftAt == null; }

    public long stayedSeconds() {
        LocalDateTime end = leftAt != null ? leftAt : lastSeenAt;
        return Math.max(0, Duration.between(enteredAt, end).getSeconds());
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public StudyRoom getRoom() { return room; }
    public LocalDateTime getEnteredAt() { return enteredAt; }
    public LocalDateTime getLastSeenAt() { return lastSeenAt; }
    public LocalDateTime getLeftAt() { return leftAt; }
}
