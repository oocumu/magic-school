package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

/**
 * [통계 프로그램이 만드는 테이블] 회원의 하루를 10분 단위 144칸으로 압축한 표.
 * slots 의 각 글자: S/C/R/A/V/E = 그 종류의 일에 집중, '.' = 방에 있었음(쉬는 중), '-' = 없음/자리비움
 *
 * 역할: DB daily_timetable 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: StatsAggregator(저장), DemoDataInitializer(공유 예시)
 * 누구를 부르나: Member
 */
@Entity
@Table(name = "daily_timetable", uniqueConstraints = @UniqueConstraint(columnNames = {"member_id", "statDate"}))
public class DailyTimetable {

    public static final int SLOTS = 144;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Column(nullable = false)
    private LocalDate statDate;

    @Column(nullable = false, length = SLOTS)
    private String slots;

    protected DailyTimetable() { }

    public DailyTimetable(Member member, LocalDate statDate, String slots) {
        this.member = member;
        this.statDate = statDate;
        this.slots = slots;
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public LocalDate getStatDate() { return statDate; }
    public String getSlots() { return slots; }
}
