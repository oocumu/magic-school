package com.academy.domain;

import jakarta.persistence.*;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * 집중 타이머 한 번(시작~종료).
 *
 * 역할: DB focus_session 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: FocusService(시작·종료), StatsAggregator·TimetableService(계산)
 * 누구를 부르나: Member, StudyRoom, TaskCategory, FocusStatus
 */
@Entity
@Table(name = "focus_session")
public class FocusSession {

    /** 실수로 켜 둔 타이머가 통계를 망치지 않도록 한 세션의 최대 길이를 제한한다. */
    public static final long MAX_SECONDS = 4 * 60 * 60;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member member;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private StudyRoom room;

    @Column(length = 60)
    private String label;              // 무엇에 집중했는지

    @Enumerated(EnumType.STRING)
    @Column(length = 15)
    private TaskCategory category;     // 하는 일 종류 (하루 표 색)

    @Column(nullable = false)
    private LocalDateTime startedAt;

    private LocalDateTime endedAt;

    @Column(nullable = false)
    private long focusSeconds;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private FocusStatus status;

    protected FocusSession() { }

    public FocusSession(Member member, StudyRoom room, String label, TaskCategory category, LocalDateTime startedAt) {
        this.member = member;
        this.room = room;
        this.label = label;
        this.category = category == null ? TaskCategory.ETC : category;
        this.startedAt = startedAt;
        this.status = FocusStatus.RUNNING;
    }

    public void finish(LocalDateTime at) {
        this.endedAt = at;
        this.focusSeconds = Math.min(MAX_SECONDS, Math.max(0, Duration.between(startedAt, at).getSeconds()));
        this.status = FocusStatus.DONE;
    }

    public boolean isRunning() { return status == FocusStatus.RUNNING; }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public StudyRoom getRoom() { return room; }
    public String getLabel() { return label; }
    public TaskCategory getCategory() { return category == null ? TaskCategory.ETC : category; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public LocalDateTime getEndedAt() { return endedAt; }
    public long getFocusSeconds() { return focusSeconds; }
    public FocusStatus getStatus() { return status; }
}
