package com.academy.repository;

import com.academy.domain.DailyTimetable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

/**
 * 역할: daily_timetable (가공) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: StatsAggregator(쓰기), DemoDataInitializer
 * 누구를 부르나: SQLite 의 daily_timetable 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface DailyTimetableRepository extends JpaRepository<DailyTimetable, Long> {
    Optional<DailyTimetable> findByMemberIdAndStatDate(Long memberId, LocalDate statDate);

    @Modifying
    @Query("delete from DailyTimetable d where d.statDate = :date")
    void deleteByStatDate(@Param("date") LocalDate date);
}
