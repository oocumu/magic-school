package com.academy.domain;

/**
 * 응원 종류.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: Cheer, ApiRequests.CheerCreate, RoomPageController(버튼 목록)
 * 누구를 부르나: 없음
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
