package com.academy.domain;

/**
 * 하는 일의 종류. 10분 단위 하루 표에서 칸 색과 글자(code)로 쓰인다.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: TaskPost, FocusSession, TimetableBuilder(칸 글자), 화면(색·이모지)
 * 누구를 부르나: 없음
 */
public enum TaskCategory {
    STUDY('S', "공부", "📖", "#5b7fc4"),
    CODING('C', "코딩", "💻", "#3f8a64"),
    READING('R', "독서", "📚", "#b07a3c"),
    ASSIGNMENT('A', "과제", "📝", "#a3455e"),
    CREATIVE('V', "창작", "🎨", "#7d5aa8"),
    ETC('E', "기타", "🕯️", "#7a7458");

    private final char code;
    private final String label;
    private final String emoji;
    private final String color;

    TaskCategory(char code, String label, String emoji, String color) {
        this.code = code; this.label = label; this.emoji = emoji; this.color = color;
    }

    public char getCode() { return code; }
    public String getLabel() { return label; }
    public String getEmoji() { return emoji; }
    public String getColor() { return color; }

    public static TaskCategory fromCode(char c) {
        for (TaskCategory t : values()) if (t.code == c) return t;
        return null;
    }
}
