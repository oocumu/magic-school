package com.academy.repository;

import com.academy.domain.DailyStat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;

/**
 * 역할: daily_stat (가공) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: StatsAggregator(쓰기), StatsQueryService(읽기)
 * 누구를 부르나: SQLite 의 daily_stat 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface DailyStatRepository extends JpaRepository<DailyStat, Long> {
    List<DailyStat> findByMemberIdAndStatDateBetweenOrderByStatDate(Long memberId, LocalDate from, LocalDate to);

    List<DailyStat> findByStatDateBetween(LocalDate from, LocalDate to);

    DailyStat findFirstByMemberIdOrderByStatDateDesc(Long memberId);

    @Modifying
    @Query("delete from DailyStat d where d.statDate = :date")
    void deleteByStatDate(@Param("date") LocalDate date);
}
