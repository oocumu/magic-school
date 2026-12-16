package com.academy.repository;

import com.academy.domain.EventLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 역할: event_log (원본 로그) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: EventLogger(쓰기), StatsAggregator(읽기), RoomService(삭제), DemoDataInitializer
 * 누구를 부르나: SQLite 의 event_log 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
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
