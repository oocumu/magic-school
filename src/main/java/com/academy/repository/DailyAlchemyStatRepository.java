package com.academy.repository;

import com.academy.domain.DailyAlchemyStat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

/**
 * 역할: daily_alchemy_stat (가공) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: StatsAggregator(쓰기), StatsQueryService(읽기)
 * 누구를 부르나: SQLite 의 daily_alchemy_stat 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface DailyAlchemyStatRepository extends JpaRepository<DailyAlchemyStat, Long> {

    @Modifying
    @Query("delete from DailyAlchemyStat d where d.statDate = :day")
    void deleteByStatDate(@Param("day") LocalDate day);

    @Query("select d from DailyAlchemyStat d join fetch d.member where d.statDate between :from and :to")
    List<DailyAlchemyStat> findByStatDateBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);
}
