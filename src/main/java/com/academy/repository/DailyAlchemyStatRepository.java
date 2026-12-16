package com.academy.repository;

import com.academy.domain.DailyAlchemyStat;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

/**
 */
public interface DailyAlchemyStatRepository extends JpaRepository<DailyAlchemyStat, Long> {

    @Modifying
    @Query("delete from DailyAlchemyStat d where d.statDate = :day")
    void deleteByStatDate(@Param("day") LocalDate day);

    @Query("select d from DailyAlchemyStat d join fetch d.member where d.statDate between :from and :to")
    List<DailyAlchemyStat> findByStatDateBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);
}
