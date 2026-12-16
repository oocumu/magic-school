package com.academy.repository;

import com.academy.domain.DailyTimetable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

/**
 */
public interface DailyTimetableRepository extends JpaRepository<DailyTimetable, Long> {
    Optional<DailyTimetable> findByMemberIdAndStatDate(Long memberId, LocalDate statDate);

    @Modifying
    @Query("delete from DailyTimetable d where d.statDate = :date")
    void deleteByStatDate(@Param("date") LocalDate date);
}
