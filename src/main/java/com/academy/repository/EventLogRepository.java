package com.academy.repository;

import com.academy.domain.EventLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import java.time.LocalDateTime;
import java.util.List;

/**
 */
public interface EventLogRepository extends JpaRepository<EventLog, Long> {
    List<EventLog> findByOccurredAtBetweenOrderByOccurredAt(LocalDateTime from, LocalDateTime to);
    EventLog findFirstByOrderByOccurredAtAsc();

    long countByMemberIdAndType(Long memberId, com.academy.domain.EventType type);

    long countByTypeAndRefId(com.academy.domain.EventType type, Long refId);

    @Modifying
    @Query("delete from EventLog e where e.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
