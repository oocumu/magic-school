package com.academy.repository;

import com.academy.domain.CastleSecret;
import com.academy.domain.SecretDiscovery;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;

/**
 */
public interface SecretDiscoveryRepository extends JpaRepository<SecretDiscovery, Long> {
    boolean existsByMemberIdAndSecretKey(Long memberId, CastleSecret secretKey);
    List<SecretDiscovery> findByMemberIdOrderByDiscoveredAt(Long memberId);
    void deleteByMemberId(Long memberId);
    List<SecretDiscovery> findByDiscoveredAtGreaterThanEqualAndDiscoveredAtLessThan(LocalDateTime from, LocalDateTime to);
}
