package com.academy.web;

import org.springframework.stereotype.Component;

/**
 * 템플릿에서 ${@fmt.duration(초)} 처럼 쓰는 작은 도우미
 *
 * 역할: 템플릿용 작은 형식 도우미: 초→"1시간 2분", 시→"밤 9시", 바이트→KB/MB, 퍼센트.
 * 누가 부르나: 템플릿에서 ${@fmt.duration(...)} 처럼 직접 호출
 * 누구를 부르나: 없음
 */
@Component("fmt")
public class ViewHelper {

    /** 3725 → "1시간 2분" */
    public String duration(long seconds) {
        long h = seconds / 3600, m = (seconds % 3600) / 60;
        if (h == 0 && m == 0) return seconds > 0 ? "1분 미만" : "0분";
        return (h > 0 ? h + "시간 " : "") + (m > 0 ? m + "분" : "").trim();
    }

    /** 21 → "밤 9시" */
    public String hour(int h) {
        if (h < 0) return "아직 몰라요";
        String part = h < 5 ? "새벽" : h < 12 ? "오전" : h < 18 ? "오후" : "밤";
        int shown = h % 12 == 0 ? 12 : h % 12;
        return part + " " + shown + "시";
    }

    /** 파일 크기 표시 */
    public String bytes(long size) {
        if (size < 1024) return size + " B";
        if (size < 1024 * 1024) return String.format("%.1f KB", size / 1024.0);
        return String.format("%.1f MB", size / 1024.0 / 1024.0);
    }

    /** 막대 그래프 높이(%) */
    public long percent(long value, long max) {
        return max <= 0 ? 0 : Math.min(100, Math.round(value * 100.0 / max));
    }
}
