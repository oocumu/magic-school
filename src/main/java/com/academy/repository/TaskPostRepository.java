package com.academy.repository;

import com.academy.domain.TaskPost;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 역할: task_post 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: TaskService, RoomService(삭제), DemoDataInitializer
 * 누구를 부르나: SQLite 의 task_post 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface TaskPostRepository extends JpaRepository<TaskPost, Long> {
    @Query("select t from TaskPost t join fetch t.member where t.room.id = :roomId and t.createdAt >= :since order by t.createdAt desc")
    List<TaskPost> findRecentInRoom(@Param("roomId") Long roomId, @Param("since") LocalDateTime since);

    @Modifying
    @Query("delete from TaskPost t where t.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
