package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 친구들에게 공유한 하루 표 (저장 시점의 스냅샷). 링크 /timetables/{code} 로 볼 수 있다.
 *
 * 역할: DB shared_timetable 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: TimetableService(공유·박수·삭제)
 * 누구를 부르나: Member
 */
@Entity
@Table(name = "shared_timetable")
public class SharedTimetable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 16)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member member;

    @Column(nullable = false)
    private LocalDate statDate;

    @Column(nullable = false, length = DailyTimetable.SLOTS)
    private String slots;

    @Column(nullable = false)
    private long focusSeconds;

    @Column(length = 80)
    private String comment;

    @Column(nullable = false)
    private int cheerCount;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    protected SharedTimetable() { }

    public SharedTimetable(String code, Member member, LocalDate statDate, String slots, long focusSeconds, String comment) {
        this.code = code;
        this.member = member;
        this.statDate = statDate;
        this.slots = slots;
        this.focusSeconds = focusSeconds;
        this.comment = comment;
        this.createdAt = LocalDateTime.now();
    }

    public void cheer() { this.cheerCount++; }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public Member getMember() { return member; }
    public LocalDate getStatDate() { return statDate; }
    public String getSlots() { return slots; }
    public long getFocusSeconds() { return focusSeconds; }
    public String getComment() { return comment; }
    public int getCheerCount() { return cheerCount; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
