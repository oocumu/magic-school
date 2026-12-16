package com.academy.domain;

/**
 * 노크턴 성 곳곳에 숨겨진 비밀 (이스터에그).
 * room = true 인 비밀을 찾으면 숨겨진 방에 들어갈 수 있게 된다.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: CastleService(발견 기록), RoomService(숨겨진 방 권한), CommonRoomInitializer
 * 누구를 부르나: 없음
 */
public enum CastleSecret {
    CHAMBER("🐍", "비밀의 방", "화장실 세면대에 새겨진 뱀 무늬를 두 번 두드렸어요", true),
    REQUIREMENT("🚪", "필요의 방", "7층 빈 벽 앞을 세 번 오가며 간절히 바랐어요", true),
    TOILET_GHOST("👻", "훌쩍이는 유령", "화장실 마지막 칸의 유령과 인사했어요", false),
    PORTRAIT("🖼️", "말하는 초상화", "복도의 졸고 있는 초상화를 깨웠어요", false),
    BLACK_CAT("🐈‍⬛", "갑옷 뒤의 고양이", "갑옷 뒤에 숨은 검은 고양이를 찾았어요", false),
    MOVING_STAIR("🌀", "움직이는 계단", "대계단 탑에서 빙글 도는 계단에 올라타 봤어요", false),
    RESTRICTED_SECTION("🔒", "열람 제한 구역", "대도서관 철문 너머 금지된 책장을 몰래 들여다봤어요", false);

    private final String emoji;
    private final String label;
    private final String hint;
    private final boolean room;

    CastleSecret(String emoji, String label, String hint, boolean room) {
        this.emoji = emoji; this.label = label; this.hint = hint; this.room = room;
    }
    public String getEmoji() { return emoji; }
    public String getLabel() { return label; }
    public String getHint() { return hint; }
    public boolean isRoom() { return room; }
}
