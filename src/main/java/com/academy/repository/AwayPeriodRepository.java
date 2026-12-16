package com.academy.repository;

import com.academy.domain.AwayPeriod;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 */
public interface AwayPeriodRepository extends JpaRepository<AwayPeriod, Long> {

    Optional<AwayPeriod> findFirstByMemberIdAndEndedAtIsNull(Long memberId);

    @Query("select a.member.id from AwayPeriod a where a.room.id = :roomId and a.endedAt is null")
    List<Long> findAwayMemberIdsInRoom(@Param("roomId") Long roomId);

    /** 기간과 겹치는 자리비움 (통계용) */
    @Query("select a from AwayPeriod a where a.startedAt < :to and (a.endedAt is null or a.endedAt >= :from)")
    List<AwayPeriod> findOverlapping(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("select a from AwayPeriod a where a.member.id = :memberId and a.startedAt < :to and (a.endedAt is null or a.endedAt >= :from)")
    List<AwayPeriod> findOverlappingForMember(@Param("memberId") Long memberId, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Modifying
    @Query("delete from AwayPeriod a where a.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
