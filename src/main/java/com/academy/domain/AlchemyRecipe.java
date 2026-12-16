package com.academy.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * 물약 조합법: 어떤 재료가 몇 개 필요한지.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: AlchemyService(me·brew), DemoDataInitializer
 * 누구를 부르나: AlchemyItem
 */
public enum AlchemyRecipe {
    CALM_TEA(AlchemyItem.CALM_TEA, "숨을 고르고 다시 책상 앞으로.",
            Map.of(AlchemyItem.MINT_LEAF, 1, AlchemyItem.SPRING_WATER, 1),
            "ADD SPRING_WATER 1|HEAT 1|ADD MINT_LEAF 1|STIR CW 2"),
    AWAKE_POTION(AlchemyItem.AWAKE_POTION, "졸음이 쏟아질 때 한 모금.",
            Map.of(AlchemyItem.NETTLE, 2, AlchemyItem.SPRING_WATER, 1),
            "ADD SPRING_WATER 1|HEAT 2|ADD NETTLE 2|STIR CW 3"),
    FOCUS_POTION(AlchemyItem.FOCUS_POTION, "25분 동안 흔들리지 않는 마음.",
            Map.of(AlchemyItem.LAVENDER, 2, AlchemyItem.MINT_LEAF, 1, AlchemyItem.SPRING_WATER, 1),
            "ADD SPRING_WATER 1|ADD LAVENDER 2|HEAT 2|STIR CW 3|ADD MINT_LEAF 1|STIR CCW 1"),
    SLEEP_POTION(AlchemyItem.SLEEP_POTION, "공부 끝난 밤, 푹 자게 해 줘요.",
            Map.of(AlchemyItem.MOONFLOWER, 2, AlchemyItem.LAVENDER, 1, AlchemyItem.SPRING_WATER, 1),
            "ADD SPRING_WATER 1|HEAT 1|ADD LAVENDER 1|STIR CCW 2|ADD MOONFLOWER 2|STIR CW 1"),
    INVISIBLE_POTION(AlchemyItem.INVISIBLE_POTION, "잠깐 아무도 날 못 보게.",
            Map.of(AlchemyItem.FIREFLY_DUST, 2, AlchemyItem.TOADSTOOL, 1, AlchemyItem.SPRING_WATER, 1),
            "ADD SPRING_WATER 1|HEAT 2|ADD TOADSTOOL 1|STIR CCW 2|ADD FIREFLY_DUST 2|STIR CW 2"),
    LUCK_POTION(AlchemyItem.LUCK_POTION, "시험 날 아침에 딱 한 병.",
            Map.of(AlchemyItem.GLOW_MUSHROOM, 1, AlchemyItem.MOONFLOWER, 1, AlchemyItem.FIREFLY_DUST, 1),
            "ADD GLOW_MUSHROOM 1|HEAT 1|ADD MOONFLOWER 1|STIR CW 2|ADD FIREFLY_DUST 1|STIR CCW 1"),
    COURAGE_POTION(AlchemyItem.COURAGE_POTION, "발표 전에 마시는 뜨거운 용기.",
            Map.of(AlchemyItem.DRAGON_SCALE, 1, AlchemyItem.MANDRAKE_ROOT, 1, AlchemyItem.NETTLE, 2),
            "ADD NETTLE 2|HEAT 3|ADD DRAGON_SCALE 1|STIR CW 2|ADD MANDRAKE_ROOT 1|STIR CCW 2");

    private final AlchemyItem potion;
    private final String description;
    private final Map<AlchemyItem, Integer> ingredients;
    private final List<Step> steps;

    /** 가마솥 조리 단계: ADD(재료 넣기) · HEAT(불 세기 0~3) · STIR(CW 시계/CCW 반시계 n바퀴) */
    public record Step(String type, AlchemyItem item, int qty, int level, String dir) { }

    AlchemyRecipe(AlchemyItem potion, String description, Map<AlchemyItem, Integer> ingredients, String steps) {
        this.potion = potion;
        this.description = description;
        this.ingredients = new LinkedHashMap<>(ingredients);
        this.steps = parse(steps);
    }

    /** "ADD SPRING_WATER 1|HEAT 2|STIR CW 3" 같은 짧은 표기를 단계 목록으로 바꾼다. */
    private static List<Step> parse(String dsl) {
        List<Step> out = new ArrayList<>();
        for (String part : dsl.split("\\|")) {
            String[] t = part.trim().split(" ");
            switch (t[0]) {
                case "ADD" -> out.add(new Step("ADD", AlchemyItem.valueOf(t[1]), Integer.parseInt(t[2]), 0, null));
                case "HEAT" -> out.add(new Step("HEAT", null, 0, Integer.parseInt(t[1]), null));
                case "STIR" -> out.add(new Step("STIR", null, Integer.parseInt(t[2]), 0, t[1]));
                default -> throw new IllegalArgumentException("알 수 없는 단계: " + part);
            }
        }
        return List.copyOf(out);
    }

    public AlchemyItem getPotion() { return potion; }
    public String getDescription() { return description; }
    public Map<AlchemyItem, Integer> getIngredients() { return ingredients; }
    public List<Step> getSteps() { return steps; }

    public static Optional<AlchemyRecipe> find(String key) {
        if (key == null) return Optional.empty();
        return Arrays.stream(values()).filter(r -> r.name().equalsIgnoreCase(key.trim())).findFirst();
    }
}
