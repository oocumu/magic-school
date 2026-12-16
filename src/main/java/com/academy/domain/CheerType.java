package com.academy.domain;

/**
 * 응원 종류.
 */
public enum CheerType {
    STAR("✨", "별가루"),
    OWL("🦉", "부엉이 편지"),
    POTION("🧪", "기운 물약"),
    CANDY("🍬", "별사탕");

    private final String emoji;
    private final String label;
    CheerType(String emoji, String label) { this.emoji = emoji; this.label = label; }
    public String getEmoji() { return emoji; }
    public String getLabel() { return label; }
}
