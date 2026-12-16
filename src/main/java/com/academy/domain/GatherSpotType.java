package com.academy.domain;

import java.util.List;
import java.util.Optional;
import java.util.Random;

/**
 * 성 안뜰·금지된 숲의 채집 장소 종류.
 * 클라이언트는 "FOREST_MUSHROOM#3" 처럼 "종류#번호" 로 장소를 보낸다.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: AlchemyService.gather()
 * 누구를 부르나: AlchemyItem, Random(가중치 뽑기)
 */
public enum GatherSpotType {
    COURTYARD_HERB(45, List.of(new Drop(AlchemyItem.LAVENDER, 34, false),
            new Drop(AlchemyItem.NETTLE, 33, false), new Drop(AlchemyItem.MINT_LEAF, 33, false))),
    COURTYARD_FOUNTAIN(45, List.of(new Drop(AlchemyItem.SPRING_WATER, 100, false))),
    FOREST_MUSHROOM(75, List.of(new Drop(AlchemyItem.TOADSTOOL, 82, false),
            new Drop(AlchemyItem.GLOW_MUSHROOM, 18, true))),
    FOREST_MOONFLOWER(90, List.of(new Drop(AlchemyItem.MOONFLOWER, 100, false))),
    FOREST_FIREFLY(60, List.of(new Drop(AlchemyItem.FIREFLY_DUST, 100, false))),
    FOREST_ROOT(120, List.of(new Drop(AlchemyItem.NETTLE, 70, false),
            new Drop(AlchemyItem.MANDRAKE_ROOT, 30, true)));

    /** 무엇이 나올지(가중치)와 희귀 여부 */
    public record Drop(AlchemyItem item, int weight, boolean rare) { }

    private final int cooldownSec;
    private final List<Drop> drops;

    GatherSpotType(int cooldownSec, List<Drop> drops) {
        this.cooldownSec = cooldownSec;
        this.drops = drops;
    }

    public int getCooldownSec() { return cooldownSec; }
    public List<Drop> getDrops() { return drops; }

    /** 가중치 확률로 하나 뽑기 */
    public Drop roll(Random random) {
        int total = drops.stream().mapToInt(Drop::weight).sum();
        int r = random.nextInt(total);
        for (Drop d : drops) {
            r -= d.weight();
            if (r < 0) return d;
        }
        return drops.get(0);
    }

    /** "FOREST_MUSHROOM#3" → FOREST_MUSHROOM */
    public static Optional<GatherSpotType> ofSpot(String spotId) {
        if (spotId == null || spotId.isBlank() || spotId.length() > 60) return Optional.empty();
        String type = spotId.split("#", 2)[0].trim();
        for (GatherSpotType t : values()) if (t.name().equals(type)) return Optional.of(t);
        return Optional.empty();
    }
}
