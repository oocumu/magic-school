package com.academy.repository;

import com.academy.domain.RoomInvite;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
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
