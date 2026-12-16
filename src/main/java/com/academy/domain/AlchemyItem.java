package com.academy.domain;

import java.util.Arrays;
import java.util.Optional;

/**
 * 물약 공방 아이템 목록 (재료 + 물약).
 * DB 에는 이름(enum 상수)만 저장하고, 이름·그림·가격은 여기서 정한다.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: AlchemyService, AlchemyRecipe, GatherSpotType, Inventory, StatsQueryService
 * 누구를 부르나: 없음 (DB 에는 이름만 저장)
 */
public enum AlchemyItem {
    // ── 재료: 안뜰 ──
    LAVENDER("라벤더", "🪻", Kind.INGREDIENT, 2, 6, "#9b7fd4"),
    NETTLE("쐐기풀", "🌿", Kind.INGREDIENT, 2, 6, "#5f9a4a"),
    MINT_LEAF("민트잎", "🍃", Kind.INGREDIENT, 2, 6, "#6fd3a8"),
    SPRING_WATER("맑은 샘물", "💧", Kind.INGREDIENT, 1, 4, "#7fc4e8"),
    // ── 재료: 금지된 숲 ──
    TOADSTOOL("독버섯", "🍄", Kind.INGREDIENT, 3, 0, "#c0453a"),
    GLOW_MUSHROOM("반딧불 버섯", "🌟", Kind.INGREDIENT, 9, 0, "#e8d36a"),
    MOONFLOWER("달빛꽃", "🌸", Kind.INGREDIENT, 4, 0, "#e9c7ff"),
    FIREFLY_DUST("반딧불 가루", "✨", Kind.INGREDIENT, 4, 0, "#ffe27a"),
    MANDRAKE_ROOT("맨드레이크 뿌리", "🥕", Kind.INGREDIENT, 12, 0, "#c98a52"),
    // ── 재료: 상점 전용 ──
    DRAGON_SCALE("용의 비늘", "🐉", Kind.INGREDIENT, 15, 30, "#c23b3b"),
    // ── 물약 ──
    FOCUS_POTION("집중의 물약", "🧪", Kind.POTION, 14, 0, "#5b8cff"),
    AWAKE_POTION("잠깨는 물약", "⚗️", Kind.POTION, 10, 0, "#7de3a0"),
    LUCK_POTION("행운의 물약", "🍀", Kind.POTION, 45, 0, "#ffd34d"),
    SLEEP_POTION("달빛 수면 물약", "🌙", Kind.POTION, 22, 0, "#b9a6ff"),
    COURAGE_POTION("용기의 물약", "🔥", Kind.POTION, 60, 0, "#ff7a45"),
    INVISIBLE_POTION("투명 물약", "🫧", Kind.POTION, 38, 0, "#d8f3ff"),
    CALM_TEA("마음 차분 차", "🍵", Kind.POTION, 8, 0, "#a3c46a"),
    // 순서를 틀리거나 끓어 넘쳐 망친 물약 (거의 값어치 없음)
    FAILED_POTION("실패한 물약", "🫠", Kind.POTION, 1, 0, "#5a5a3c");

    public enum Kind { INGREDIENT, POTION }

    private final String label;
    private final String emoji;
    private final Kind kind;
    private final int sellPrice;
    private final int buyPrice;      // 0 이면 상점에서 안 팖
    private final String color;      // 가마솥·물약 색

    AlchemyItem(String label, String emoji, Kind kind, int sellPrice, int buyPrice, String color) {
        this.label = label; this.emoji = emoji; this.kind = kind;
        this.sellPrice = sellPrice; this.buyPrice = buyPrice; this.color = color;
    }

    public String getLabel() { return label; }
    public String getEmoji() { return emoji; }
    public Kind getKind() { return kind; }
    public int getSellPrice() { return sellPrice; }
    public int getBuyPrice() { return buyPrice; }
    public String getColor() { return color; }

    public static Optional<AlchemyItem> find(String key) {
        if (key == null) return Optional.empty();
        return Arrays.stream(values()).filter(i -> i.name().equalsIgnoreCase(key.trim())).findFirst();
    }
}
