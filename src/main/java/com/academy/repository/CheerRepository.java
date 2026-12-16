package com.academy.repository;

import com.academy.domain.Cheer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;

/**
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
