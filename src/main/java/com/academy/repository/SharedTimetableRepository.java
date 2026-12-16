package com.academy.repository;

import com.academy.domain.SharedTimetable;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

/**
 * 역할: shared_timetable 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: TimetableService, DemoDataInitializer
 * 누구를 부르나: SQLite 의 shared_timetable 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface SharedTimetableRepository extends JpaRepository<SharedTimetable, Long> {
    Optional<SharedTimetable> findByCode(String code);
    boolean existsByCode(String code);

    @Query("select s from SharedTimetable s join fetch s.member order by s.createdAt desc")
    List<SharedTimetable> findRecent(Pageable pageable);

    @Query("select s from SharedTimetable s join fetch s.member where s.member.id = :memberId order by s.createdAt desc")
    List<SharedTimetable> findByMemberId(@Param("memberId") Long memberId);
}
