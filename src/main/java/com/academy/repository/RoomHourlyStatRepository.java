package com.academy.repository;

import com.academy.domain.RoomHourlyStat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;

/**
 * 역할: room_hourly_stat (가공) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: StatsAggregator(쓰기), StatsQueryService(히트맵), RoomService(삭제)
 * 누구를 부르나: SQLite 의 room_hourly_stat 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface RoomHourlyStatRepository extends JpaRepository<RoomHourlyStat, Long> {
    List<RoomHourlyStat> findByRoomIdAndStatDateBetween(Long roomId, LocalDate from, LocalDate to);

    @Modifying
    @Query("delete from RoomHourlyStat s where s.statDate = :date")
    void deleteByStatDate(@Param("date") LocalDate date);

    @Modifying
    @Query("delete from RoomHourlyStat s where s.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
