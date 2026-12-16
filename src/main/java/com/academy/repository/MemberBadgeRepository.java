package com.academy.repository;

import com.academy.domain.Badge;
import com.academy.domain.MemberBadge;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

/**
 */
public interface MemberBadgeRepository extends JpaRepository<MemberBadge, Long> {
    List<MemberBadge> findByMemberIdOrderByEarnedAt(Long memberId);
    boolean existsByMemberIdAndBadge(Long memberId, Badge badge);
}
