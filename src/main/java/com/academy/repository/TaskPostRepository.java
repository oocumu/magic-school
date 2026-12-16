package com.academy.repository;

import com.academy.domain.TaskPost;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;

/**
 */
public interface TaskPostRepository extends JpaRepository<TaskPost, Long> {
    @Query("select t from TaskPost t join fetch t.member where t.room.id = :roomId and t.createdAt >= :since order by t.createdAt desc")
    List<TaskPost> findRecentInRoom(@Param("roomId") Long roomId, @Param("since") LocalDateTime since);

    @Modifying
    @Query("delete from TaskPost t where t.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
