package com.academy.repository;

import com.academy.domain.CastleSecret;
import com.academy.domain.SecretDiscovery;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 역할: secret_discovery 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: CastleService, RoomService(숨겨진 방 권한), StatsAggregator, DemoDataInitializer
 * 누구를 부르나: SQLite 의 secret_discovery 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface SecretDiscoveryRepository extends JpaRepository<SecretDiscovery, Long> {
    boolean existsByMemberIdAndSecretKey(Long memberId, CastleSecret secretKey);
    List<SecretDiscovery> findByMemberIdOrderByDiscoveredAt(Long memberId);
    void deleteByMemberId(Long memberId);
    List<SecretDiscovery> findByDiscoveredAtGreaterThanEqualAndDiscoveredAtLessThan(LocalDateTime from, LocalDateTime to);
}
