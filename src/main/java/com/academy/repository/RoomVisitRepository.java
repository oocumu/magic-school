package com.academy.repository;

import com.academy.domain.RoomVisit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * 역할: room_visit 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: PresenceService, FocusService, ChatService, CastleService, RoomService, TimetableService, StatsAggregator
 * 누구를 부르나: SQLite 의 room_visit 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface RoomVisitRepository extends JpaRepository<RoomVisit, Long> {

    /** 지금 방에 있는 사람들 (퇴장 기록이 없는 방문) */
    @Query("select v from RoomVisit v join fetch v.member where v.room.id = :roomId and v.leftAt is null order by v.enteredAt")
    List<RoomVisit> findActiveInRoom(@Param("roomId") Long roomId);

    Optional<RoomVisit> findFirstByMemberIdAndRoomIdAndLeftAtIsNull(Long memberId, Long roomId);

    List<RoomVisit> findByMemberIdAndLeftAtIsNull(Long memberId);

    /** heartbeat 가 끊긴(창을 그냥 닫은) 방문들 */
    List<RoomVisit> findByLeftAtIsNullAndLastSeenAtBefore(LocalDateTime threshold);

    @Query("select count(v) from RoomVisit v where v.room.id = :roomId and v.leftAt is null")
    long countActiveInRoom(@Param("roomId") Long roomId);

    /** 기간과 겹치는 방문 (통계용) */
    @Query("select v from RoomVisit v where v.enteredAt < :to and (v.leftAt is null or v.leftAt >= :from)")
    List<RoomVisit> findOverlapping(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("select v from RoomVisit v where v.member.id = :memberId and v.enteredAt < :to and (v.leftAt is null or v.leftAt >= :from)")
    List<RoomVisit> findOverlappingForMember(@Param("memberId") Long memberId, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Modifying
    @Query("delete from RoomVisit v where v.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
