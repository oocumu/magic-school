package com.academy.repository;

import com.academy.domain.Cheer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 역할: cheer 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: TaskService, RoomService(삭제)
 * 누구를 부르나: SQLite 의 cheer 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface CheerRepository extends JpaRepository<Cheer, Long> {
    @Query("select c from Cheer c join fetch c.sender where c.task.id = :taskId order by c.createdAt desc")
    List<Cheer> findByTaskId(@Param("taskId") Long taskId);

    @Query("select c from Cheer c join fetch c.task t join fetch t.member where c.createdAt between :from and :to")
    List<Cheer> findBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Modifying
    @Query("delete from Cheer c where c.task.id in (select t.id from TaskPost t where t.room.id = :roomId)")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
