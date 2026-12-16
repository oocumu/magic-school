package com.academy.repository;

import com.academy.domain.RoomHourlyStat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;

/**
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
