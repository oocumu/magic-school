package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

/**
 * [통계 프로그램이 만드는 테이블] 방별·날짜별·시간대별 혼잡도.
 * "몇 시에 사람이 많은 방인가?" 를 보여 주는 히트맵에 쓰인다.
 *
 * 역할: DB room_hourly_stat 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: StatsAggregator(저장), StatsQueryService(히트맵)
 * 누구를 부르나: StudyRoom
 */
@Entity
@Table(name = "room_hourly_stat",
       uniqueConstraints = @UniqueConstraint(columnNames = {"room_id", "statDate", "hourOfDay"}))
public class RoomHourlyStat {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id")
    private StudyRoom room;

    @Column(nullable = false)
    private LocalDate statDate;

    @Column(nullable = false)
    private int hourOfDay;

    private int uniqueVisitors;     // 이 시간에 한 번이라도 있었던 사람 수
    private int peakConcurrent;     // 동시에 있었던 최대 인원
    private long focusSeconds;      // 이 시간 동안 방 전체 집중 시간

    protected RoomHourlyStat() { }

    public RoomHourlyStat(StudyRoom room, LocalDate statDate, int hourOfDay,
                          int uniqueVisitors, int peakConcurrent, long focusSeconds) {
        this.room = room;
        this.statDate = statDate;
        this.hourOfDay = hourOfDay;
        this.uniqueVisitors = uniqueVisitors;
        this.peakConcurrent = peakConcurrent;
        this.focusSeconds = focusSeconds;
    }

    public Long getId() { return id; }
    public StudyRoom getRoom() { return room; }
    public LocalDate getStatDate() { return statDate; }
    public int getHourOfDay() { return hourOfDay; }
    public int getUniqueVisitors() { return uniqueVisitors; }
    public int getPeakConcurrent() { return peakConcurrent; }
    public long getFocusSeconds() { return focusSeconds; }
}
