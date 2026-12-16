package com.academy.repository;

import com.academy.domain.AlchemyItem;
import com.academy.domain.Inventory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 * 역할: inventory (가방) 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: AlchemyService, DemoDataInitializer
 * 누구를 부르나: SQLite 의 inventory 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface InventoryRepository extends JpaRepository<Inventory, Long> {
    List<Inventory> findByMemberIdOrderByIdAsc(Long memberId);
    Optional<Inventory> findByMemberIdAndItem(Long memberId, AlchemyItem item);
}
