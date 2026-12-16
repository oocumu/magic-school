package com.academy.repository;

import com.academy.domain.RoomMember;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 */
public interface RoomMemberRepository extends JpaRepository<RoomMember, Long> {
    boolean existsByRoomIdAndMemberId(Long roomId, Long memberId);

    @Query("select rm.room.id from RoomMember rm where rm.member.id = :memberId")
    List<Long> findRoomIdsByMemberId(@Param("memberId") Long memberId);

    @Modifying
    @Query("delete from RoomMember rm where rm.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
