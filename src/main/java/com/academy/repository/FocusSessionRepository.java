package com.academy.repository;

import com.academy.domain.FocusSession;
import com.academy.domain.FocusStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 */
public interface FocusSessionRepository extends JpaRepository<FocusSession, Long> {
    Optional<FocusSession> findFirstByMemberIdAndStatus(Long memberId, FocusStatus status);

    @Query("select f from FocusSession f join fetch f.member where f.room.id = :roomId and f.status = com.academy.domain.FocusStatus.RUNNING")
    List<FocusSession> findRunningInRoom(@Param("roomId") Long roomId);

    List<FocusSession> findByStatusAndStartedAtBefore(FocusStatus status, LocalDateTime threshold);

    List<FocusSession> findTop10ByMemberIdAndStatusOrderByStartedAtDesc(Long memberId, FocusStatus status);

    /** 기간과 겹치는 완료 세션 (통계용) */
    @Query("select f from FocusSession f where f.status = com.academy.domain.FocusStatus.DONE and f.startedAt < :to and f.endedAt >= :from")
    List<FocusSession> findDoneOverlapping(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("select f from FocusSession f where f.member.id = :memberId and f.status = com.academy.domain.FocusStatus.DONE and f.startedAt < :to and f.endedAt >= :from")
    List<FocusSession> findDoneOverlappingForMember(@Param("memberId") Long memberId, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Modifying
    @Query("delete from FocusSession f where f.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
