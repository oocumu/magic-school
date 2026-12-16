package com.academy.repository;

import com.academy.domain.RoomFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

/**
 * 역할: room_file (파일 정보만) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: RoomFileService, RoomService(삭제)
 * 누구를 부르나: SQLite 의 room_file 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface RoomFileRepository extends JpaRepository<RoomFile, Long> {
    @Query("select f from RoomFile f join fetch f.uploader where f.room.id = :roomId order by f.uploadedAt desc")
    List<RoomFile> findByRoomId(@Param("roomId") Long roomId);

    @Modifying
    @Query("delete from RoomFile f where f.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
