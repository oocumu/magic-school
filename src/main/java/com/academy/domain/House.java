package com.academy.domain;

/**
 * 기숙사(아바타 색, 분위기, 기숙사 휴게실을 정하는 값).
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: Member, StudyRoom(휴게실), RoomService·CastleService(출입), StatsQueryService(기숙사 컵), 폼들
 * 누구를 부르나: RoomTheme
 */
public enum House {
    STAR("아스트렐 기숙사", "#ffd66b", "⭐", "별을 읽는 탐구심. 밤새 질문을 품고 답을 찾아 나서는 마법사들",
            "금빛 별자리가 그려진 둥근 천장 아래, 망원경과 천구의가 놓인 탑 꼭대기 휴게실"),
    MOON("루나리스 기숙사", "#b9a6ff", "🌙", "조용한 지혜. 은은한 달빛처럼 차분하게 깊이 생각하는 마법사들",
            "은빛 초승달 창과 보랏빛 커튼, 끝없는 책장이 이어진 고요한 서재 휴게실"),
    DAWN("오렐리아 기숙사", "#ff9fb8", "🌅", "용기와 따뜻함. 가장 먼저 일어나 친구를 깨우는 다정한 마법사들",
            "타닥타닥 벽난로와 장밋빛 소파, 새벽 노을빛 깃발이 걸린 아늑한 휴게실"),
    FOREST("실바린 기숙사", "#8fe3b5", "🌿", "성실과 다정함. 뿌리 깊은 나무처럼 꾸준히 자라는 마법사들",
            "덩굴과 화분, 둥근 나무 문과 이끼 낀 돌벽이 있는 숲속 오두막 휴게실");

    // 이름은 라틴어 뿌리에서 지었어요: astrum(별) · luna(달) · aurora(새벽) · silva(숲)
    private final String label;
    private final String color;
    private final String crest;
    private final String description;
    private final String lounge;

    House(String label, String color, String crest, String description, String lounge) {
        this.label = label;
        this.color = color;
        this.crest = crest;
        this.description = description;
        this.lounge = lounge;
    }

    public String getLabel() { return label; }
    public String getColor() { return color; }
    /** 문장(紋章) 이모지 */
    public String getCrest() { return crest; }
    /** 기숙사 성격 한 줄 */
    public String getDescription() { return description; }
    /** 휴게실 인테리어 한 줄 미리보기 */
    public String getLounge() { return lounge; }
    /** 휴게실 이름 (예: 아스트렐 휴게실) */
    public String getLoungeName() { return getTheme().getLabel(); }

    /** 이 기숙사 휴게실의 3D 테마 */
    public RoomTheme getTheme() {
        return switch (this) {
            case STAR -> RoomTheme.STAR_COMMON;
            case MOON -> RoomTheme.MOON_COMMON;
            case DAWN -> RoomTheme.DAWN_COMMON;
            case FOREST -> RoomTheme.FOREST_COMMON;
        };
    }
}
