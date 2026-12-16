package com.academy.domain;

/**
 * 자습실 테마. 3D 방의 소품과 색이 바뀐다.
 */
public enum RoomTheme {
    LIBRARY("고요한 도서관"),
    GREENHOUSE("약초 온실"),
    OBSERVATORY("별 관측탑"),
    POTION("물약 연구실"),
    GREAT_HALL("대연회장"),
    GRAND_LIBRARY("대도서관"),           // 성 안의 공용 도서관 (누구나 들어와 공부)
    // ↓ 기숙사 휴게실 전용 (방 만들 때 고를 수 없음)
    STAR_COMMON("아스트렐 휴게실"),
    MOON_COMMON("루나리스 휴게실"),
    DAWN_COMMON("오렐리아 휴게실"),
    FOREST_COMMON("실바린 휴게실"),
    // ↓ 성 안에 숨겨진 방 (찾아낸 사람만 들어갈 수 있음)
    SECRET_CHAMBER("비밀의 방"),
    REQUIREMENT("필요의 방");

    private final String label;
    RoomTheme(String label) { this.label = label; }
    public String getLabel() { return label; }

    /** 일반 방을 만들 때 고를 수 있는 테마인가? (대연회장·휴게실은 공용 방 전용) */
    public boolean isSelectable() {
        return this == LIBRARY || this == GREENHOUSE || this == OBSERVATORY || this == POTION;
    }
}
