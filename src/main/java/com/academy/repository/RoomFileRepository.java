package com.academy.repository;

import com.academy.domain.RoomFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

/**
 */
public interface RoomFileRepository extends JpaRepository<RoomFile, Long> {
    @Query("select f from RoomFile f join fetch f.uploader where f.room.id = :roomId order by f.uploadedAt desc")
    List<RoomFile> findByRoomId(@Param("roomId") Long roomId);

    @Modifying
    @Query("delete from RoomFile f where f.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
