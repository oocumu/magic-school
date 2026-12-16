package com.academy.repository;

import com.academy.domain.Member;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

/**
 * 역할: member 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: MemberService, LoginMemberService, SignupCodeService, AlchemyService, StatsAggregator, 초기화 클래스들
 * 누구를 부르나: SQLite 의 member 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface MemberRepository extends JpaRepository<Member, Long> {
    Optional<Member> findByUsername(String username);
    boolean existsByUsername(String username);
    Optional<Member> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
}
