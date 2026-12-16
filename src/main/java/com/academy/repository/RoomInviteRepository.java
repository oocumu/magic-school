package com.academy.repository;

import com.academy.domain.RoomInvite;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * 역할: room_invite 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: InviteService, RoomService(삭제)
 * 누구를 부르나: SQLite 의 room_invite 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface RoomInviteRepository extends JpaRepository<RoomInvite, Long> {
    Optional<RoomInvite> findByCode(String code);
    boolean existsByCode(String code);

    @Query("select i from RoomInvite i join fetch i.inviter where i.room.id = :roomId order by i.createdAt desc")
    List<RoomInvite> findByRoomId(@Param("roomId") Long roomId);

    @Modifying
    @Query("delete from RoomInvite i where i.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
