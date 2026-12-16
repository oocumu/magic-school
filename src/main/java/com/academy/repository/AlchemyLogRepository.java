package com.academy.repository;

import com.academy.domain.AlchemyLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

/**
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
