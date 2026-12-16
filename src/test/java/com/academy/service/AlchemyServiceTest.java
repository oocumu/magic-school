package com.academy.service;

import com.academy.domain.*;
import com.academy.exception.BusinessException;
import com.academy.repository.AlchemyLogRepository;
import com.academy.repository.InventoryRepository;
import com.academy.repository.MemberRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/** 물약 공방 규칙(조합·판매·구매·쿨타임) 단위 테스트. DB 대신 가짜 저장소(Mockito)를 쓴다. */
class AlchemyServiceTest {

    private final Map<AlchemyItem, Inventory> bag = new EnumMap<>(AlchemyItem.class);
    private Member luna;
    private AlchemyService service;
    private GatherCooldowns cooldowns;

    @BeforeEach
    void setUp() {
        luna = new Member("luna", "x", "루나", House.MOON);
        ReflectionTestUtils.setField(luna, "id", 1L);
        MemberRepository members = mock(MemberRepository.class);
        when(members.findById(1L)).thenReturn(Optional.of(luna));
        InventoryRepository inv = mock(InventoryRepository.class);
        when(inv.findByMemberIdOrderByIdAsc(anyLong())).thenAnswer(a -> new ArrayList<>(bag.values()));
        when(inv.findByMemberIdAndItem(anyLong(), any())).thenAnswer(a -> Optional.ofNullable(bag.get((AlchemyItem) a.getArgument(1))));
        when(inv.save(any())).thenAnswer(a -> { Inventory i = a.getArgument(0); bag.put(i.getItem(), i); return i; });
        AlchemyLogRepository logs = mock(AlchemyLogRepository.class);
        cooldowns = new GatherCooldowns();
        service = new AlchemyService(members, inv, logs, cooldowns);
    }

    private void give(AlchemyItem item, int qty) {
        bag.computeIfAbsent(item, i -> new Inventory(luna, i)).add(qty);
    }

    private int qty(AlchemyItem item) { return bag.containsKey(item) ? bag.get(item).getQty() : 0; }

    @Test
    void 새_회원은_20골드로_시작한다() {
        assertEquals(20, luna.getCoins());
    }

    @Test
    void 젓기_점수에_따라_등급이_정해진다() {
        assertEquals("완벽", AlchemyService.grade(85));
        assertEquals("좋음", AlchemyService.grade(50));
        assertEquals("평범", AlchemyService.grade(49));
        assertEquals("실패", AlchemyService.grade(19));
    }

    @Test
    void 조리_단계에서_넣는_재료_합계는_조합법_재료와_같다() {
        for (AlchemyRecipe r : AlchemyRecipe.values()) {
            Map<AlchemyItem, Integer> sum = new EnumMap<>(AlchemyItem.class);
            r.getSteps().stream().filter(s -> "ADD".equals(s.type())).forEach(s -> sum.merge(s.item(), s.qty(), Integer::sum));
            assertEquals(new EnumMap<>(r.getIngredients()), sum, r.name());
        }
    }

    @Test
    void 망친_물약은_재료를_쓰고_실패한_물약_한_병이_된다() {
        give(AlchemyItem.MINT_LEAF, 1);
        give(AlchemyItem.SPRING_WATER, 1);
        var r = service.brew(1L, "CALM_TEA", 5);
        assertEquals("실패", r.grade());
        assertEquals("FAILED_POTION", r.potion().key());
        assertEquals(0, qty(AlchemyItem.MINT_LEAF));
        assertEquals(0, qty(AlchemyItem.CALM_TEA));
        assertEquals(1, qty(AlchemyItem.FAILED_POTION));
    }

    @Test
    void 재료가_있으면_물약을_만들고_재료가_줄어든다() {
        give(AlchemyItem.MINT_LEAF, 1);
        give(AlchemyItem.SPRING_WATER, 3);
        var r = service.brew(1L, "CALM_TEA", 60);
        assertEquals("좋음", r.grade());
        assertEquals(1, r.qty());
        assertEquals(0, qty(AlchemyItem.MINT_LEAF));
        assertEquals(2, qty(AlchemyItem.SPRING_WATER));
        assertEquals(1, qty(AlchemyItem.CALM_TEA));
    }

    @Test
    void 완벽하게_저으면_두_병이_나온다() {
        give(AlchemyItem.MINT_LEAF, 1);
        give(AlchemyItem.SPRING_WATER, 1);
        assertEquals(2, service.brew(1L, "CALM_TEA", 95).qty());
    }

    @Test
    void 재료가_모자라면_400이고_아무것도_줄지_않는다() {
        give(AlchemyItem.LAVENDER, 1);
        give(AlchemyItem.MINT_LEAF, 1);
        give(AlchemyItem.SPRING_WATER, 1);
        BusinessException e = assertThrows(BusinessException.class, () -> service.brew(1L, "FOCUS_POTION", 90));
        assertEquals(400, e.getStatus());
        assertEquals(1, qty(AlchemyItem.LAVENDER));
    }

    @Test
    void 팔면_골드가_늘고_사면_줄어든다() {
        give(AlchemyItem.FOCUS_POTION, 2);
        var s = service.sell(1L, "FOCUS_POTION", 2);
        assertEquals(28, s.earned());
        assertEquals(48, s.coins());
        var b = service.buy(1L, "DRAGON_SCALE", 1);
        assertEquals(18, b.coins());
        assertEquals(1, qty(AlchemyItem.DRAGON_SCALE));
        assertThrows(BusinessException.class, () -> service.buy(1L, "DRAGON_SCALE", 1));    // 18 < 30
        assertThrows(BusinessException.class, () -> service.sell(1L, "FOCUS_POTION", 1));   // 다 팔았음
    }

    @Test
    void 같은_장소는_쿨타임_동안_다시_채집할_수_없다() {
        var g = service.gather(1L, "COURTYARD_FOUNTAIN#1");
        assertEquals("SPRING_WATER", g.item().key());
        assertThrows(AlchemyService.CooldownException.class, () -> service.gather(1L, "COURTYARD_FOUNTAIN#1"));
        assertDoesNotThrow(() -> service.gather(1L, "COURTYARD_FOUNTAIN#2"));    // 다른 장소는 OK
        assertThrows(BusinessException.class, () -> service.gather(1L, "MOON#1"));
    }

    @Test
    void 상점_구매가는_판매가보다_비싸다() {
        for (AlchemyItem i : AlchemyItem.values()) {
            if (i.getBuyPrice() > 0) assertTrue(i.getBuyPrice() > i.getSellPrice(), i.name());
        }
    }
}
