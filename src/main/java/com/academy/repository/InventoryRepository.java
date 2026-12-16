package com.academy.repository;

import com.academy.domain.AlchemyItem;
import com.academy.domain.Inventory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 */
public interface InventoryRepository extends JpaRepository<Inventory, Long> {
    List<Inventory> findByMemberIdOrderByIdAsc(Long memberId);
    Optional<Inventory> findByMemberIdAndItem(Long memberId, AlchemyItem item);
}
