package com.academy.repository;

import com.academy.domain.RoomMember;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 * 역할: room_member 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: InviteService(등록), RoomService(출입 권한 확인·삭제)
 * 누구를 부르나: SQLite 의 room_member 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface RoomMemberRepository extends JpaRepository<RoomMember, Long> {
    boolean existsByRoomIdAndMemberId(Long roomId, Long memberId);

    @Query("select rm.room.id from RoomMember rm where rm.member.id = :memberId")
    List<Long> findRoomIdsByMemberId(@Param("memberId") Long memberId);

    @Modifying
    @Query("delete from RoomMember rm where rm.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
