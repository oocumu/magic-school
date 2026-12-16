package com.academy.repository;

import com.academy.domain.DailyStat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;

/**
 */
public interface DailyStatRepository extends JpaRepository<DailyStat, Long> {
    List<DailyStat> findByMemberIdAndStatDateBetweenOrderByStatDate(Long memberId, LocalDate from, LocalDate to);

    List<DailyStat> findByStatDateBetween(LocalDate from, LocalDate to);

    DailyStat findFirstByMemberIdOrderByStatDateDesc(Long memberId);

    @Modifying
    @Query("delete from DailyStat d where d.statDate = :date")
    void deleteByStatDate(@Param("date") LocalDate date);
}
