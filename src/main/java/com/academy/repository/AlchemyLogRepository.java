package com.academy.repository;

import com.academy.domain.AlchemyLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 역할: alchemy_log 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: AlchemyService(기록), StatsAggregator(하루치 읽기), DemoDataInitializer
 * 누구를 부르나: SQLite 의 alchemy_log 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface AlchemyLogRepository extends JpaRepository<AlchemyLog, Long> {

    /** 지금까지 만든 물약 개수 */
    @Query("select coalesce(sum(l.qty), 0) from AlchemyLog l where l.member.id = :memberId and l.action = com.academy.domain.AlchemyLog.Action.BREW")
    long sumBrewed(@Param("memberId") Long memberId);

    /** 통계 프로그램용: 하루치 원본 로그 */
    @Query("select l from AlchemyLog l join fetch l.member where l.createdAt >= :from and l.createdAt < :to order by l.createdAt")
    List<AlchemyLog> findInRange(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    AlchemyLog findFirstByOrderByCreatedAtAsc();
}
