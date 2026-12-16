package com.academy.repository;

import com.academy.domain.SharedTimetable;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 */
public interface SharedTimetableRepository extends JpaRepository<SharedTimetable, Long> {
    Optional<SharedTimetable> findByCode(String code);
    boolean existsByCode(String code);

    @Query("select s from SharedTimetable s join fetch s.member order by s.createdAt desc")
    List<SharedTimetable> findRecent(Pageable pageable);

    @Query("select s from SharedTimetable s join fetch s.member where s.member.id = :memberId order by s.createdAt desc")
    List<SharedTimetable> findByMemberId(@Param("memberId") Long memberId);
}
