package com.academy.repository;

import com.academy.domain.Badge;
import com.academy.domain.MemberBadge;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

/**
 * 역할: member_badge (가공) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: StatsAggregator, CastleService(비밀 탐험가), StatsQueryService
 * 누구를 부르나: SQLite 의 member_badge 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface MemberBadgeRepository extends JpaRepository<MemberBadge, Long> {
    List<MemberBadge> findByMemberIdOrderByEarnedAt(Long memberId);
    boolean existsByMemberIdAndBadge(Long memberId, Badge badge);
}
