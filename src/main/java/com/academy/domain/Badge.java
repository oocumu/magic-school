package com.academy.domain;

/**
 * 통계 프로그램이 규칙에 따라 부여하는 마법 칭호.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: StatsAggregator(규칙으로 부여), CastleService(SECRET_KEEPER), MyPageController(표시)
 * 누구를 부르나: 없음
 */
public enum Badge {
    FIRST_SPELL("🪄", "첫 주문", "처음으로 집중 타이머를 완료했어요"),
    DAWN_OWL("🦉", "새벽 부엉이", "새벽 4~7시에 집중한 기록이 있어요"),
    NIGHT_WITCH("🌙", "한밤의 마녀", "밤 10시~새벽 2시에 집중한 기록이 있어요"),
    HOURGLASS("⏳", "모래시계 장인", "하루 3시간 이상 집중했어요"),
    STREAK_3("🔥", "꺼지지 않는 촛불", "3일 연속으로 집중했어요"),
    STREAK_7("🌟", "일주일의 별", "7일 연속으로 집중했어요"),
    WARM_HEART("💌", "따뜻한 마법사", "응원을 10번 이상 보냈어요"),
    BELOVED("🎀", "모두의 친구", "응원을 10번 이상 받았어요"),
    SECRET_KEEPER("🗝️", "비밀 탐험가", "노크턴 성의 숨겨진 방을 찾아냈어요");

    private final String emoji;
    private final String title;
    private final String description;
    Badge(String emoji, String title, String description) {
        this.emoji = emoji; this.title = title; this.description = description;
    }
    public String getEmoji() { return emoji; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
}
