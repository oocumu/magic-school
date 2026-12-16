package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

/**
 * [통계 프로그램이 만드는 테이블] 회원별 하루 요약.
 * 원본 로그(event_log, focus_session, room_visit, cheer)를 가공해서 저장한다.
 *
 * 역할: DB daily_stat 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: StatsAggregator(저장), StatsQueryService(랭킹·요약·기숙사 컵)
 * 누구를 부르나: Member
 */
@Entity
@Table(name = "daily_stat",
       uniqueConstraints = @UniqueConstraint(columnNames = {"member_id", "statDate"}))
public class DailyStat {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Column(nullable = false)
    private LocalDate statDate;

    private long focusSeconds;        // 총 집중 시간
    private int focusCount;           // 완료한 타이머 수
    private long longestFocusSeconds; // 가장 길게 집중한 한 번
    private int visitCount;           // 입장 횟수
    private long staySeconds;         // 방에 머문 총 시간
    private int focusRate;            // 머문 시간 중 집중 비율(%)
    private int peakHour = -1;        // 가장 많이 집중한 시각(0~23)
    private int cheersGiven;
    private int cheersReceived;
    private int streakDays;           // 이 날까지 연속 집중 일수

    protected DailyStat() { }

    public DailyStat(Member member, LocalDate statDate) {
        this.member = member;
        this.statDate = statDate;
    }

    public void fill(long focusSeconds, int focusCount, long longestFocusSeconds, int visitCount,
                     long staySeconds, int peakHour, int cheersGiven, int cheersReceived, int streakDays) {
        this.focusSeconds = focusSeconds;
        this.focusCount = focusCount;
        this.longestFocusSeconds = longestFocusSeconds;
        this.visitCount = visitCount;
        this.staySeconds = staySeconds;
        this.focusRate = staySeconds == 0 ? 0 : (int) Math.min(100, focusSeconds * 100 / staySeconds);
        this.peakHour = peakHour;
        this.cheersGiven = cheersGiven;
        this.cheersReceived = cheersReceived;
        this.streakDays = streakDays;
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public LocalDate getStatDate() { return statDate; }
    public long getFocusSeconds() { return focusSeconds; }
    public int getFocusCount() { return focusCount; }
    public long getLongestFocusSeconds() { return longestFocusSeconds; }
    public int getVisitCount() { return visitCount; }
    public long getStaySeconds() { return staySeconds; }
    public int getFocusRate() { return focusRate; }
    public int getPeakHour() { return peakHour; }
    public int getCheersGiven() { return cheersGiven; }
    public int getCheersReceived() { return cheersReceived; }
    public int getStreakDays() { return streakDays; }
}
