package com.academy.stats;

import com.academy.domain.DailyTimetable;
import com.academy.domain.TaskCategory;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * ★ 10분 단위 하루 표 만들기 ★ (통계 프로그램과 마이페이지가 같이 쓴다)
 *
 * 하루(24시간)를 10분짜리 칸 144개로 나누고, 칸마다
 *   - 종류별 집중 시간 (FocusSession, 카테고리별)
 *   - 방에 있었지만 집중하지 않은 시간 (RoomVisit − 자리비움 − 집중)
 * 을 초 단위로 계산한 뒤 가장 큰 쪽을 그 칸의 값으로 정한다.
 * 가장 큰 값도 5분(300초)이 안 되면 빈칸('-'). 자리비움 시간은 절대 "있음"으로 치지 않는다.
 *
 * 결과 글자: S/C/R/A/V/E = 종류별 집중, '.' = 방에 있음(쉬는 중), '-' = 없음
 *
 * 역할: 하루를 10분×144칸으로 나눠 칸마다 가장 오래 한 일(S/C/R/A/V/E, '.', '-')을 정하는 계산기.
 * 누가 부르나: StatsAggregator(daily_timetable 저장), TimetableService(실시간 계산)
 * 누구를 부르나: 없음 (순수 계산, static 메서드)
 */
public final class TimetableBuilder {

    public static final int SLOT_MINUTES = 10;
    public static final long MIN_SECONDS = 300;
    public static final char PRESENT = '.';
    public static final char EMPTY = '-';

    private TimetableBuilder() { }

    /** 시간 구간 하나 (집중 구간이면 category 가 있다) */
    public record Span(LocalDateTime start, LocalDateTime end, TaskCategory category) {
        public static Span of(LocalDateTime start, LocalDateTime end) { return new Span(start, end, null); }
    }

    public record Result(String slots, long focusSeconds, Map<String, Long> byCategory) { }

    public static Result build(LocalDateTime dayStart, List<Span> focus, List<Span> visits, List<Span> aways) {
        StringBuilder sb = new StringBuilder(DailyTimetable.SLOTS);
        Map<TaskCategory, Long> totals = new EnumMap<>(TaskCategory.class);
        long focusTotal = 0;

        for (int i = 0; i < DailyTimetable.SLOTS; i++) {
            LocalDateTime s = dayStart.plusMinutes((long) i * SLOT_MINUTES);
            LocalDateTime e = s.plusMinutes(SLOT_MINUTES);

            Map<TaskCategory, Long> perCat = new EnumMap<>(TaskCategory.class);
            long slotFocus = 0;
            for (Span f : focus) {
                long sec = overlap(f.start(), f.end(), s, e);
                if (sec > 0) {
                    TaskCategory c = f.category() == null ? TaskCategory.ETC : f.category();
                    perCat.merge(c, sec, Long::sum);
                    totals.merge(c, sec, Long::sum);
                    slotFocus += sec;
                }
            }
            focusTotal += slotFocus;

            long visit = 0, away = 0;
            for (Span v : visits) visit += overlap(v.start(), v.end(), s, e);
            for (Span a : aways) away += overlap(a.start(), a.end(), s, e);
            long present = Math.max(0, Math.min(visit, SLOT_MINUTES * 60L) - away - slotFocus);

            char best = EMPTY;
            long bestSec = present;
            if (present > 0) best = PRESENT;
            for (Map.Entry<TaskCategory, Long> en : perCat.entrySet()) {
                if (en.getValue() > bestSec) { bestSec = en.getValue(); best = en.getKey().getCode(); }
            }
            sb.append(bestSec >= MIN_SECONDS ? best : EMPTY);
        }

        Map<String, Long> byCategory = new LinkedHashMap<>();
        for (TaskCategory c : TaskCategory.values()) byCategory.put(c.name(), totals.getOrDefault(c, 0L));
        return new Result(sb.toString(), focusTotal, byCategory);
    }

    static long overlap(LocalDateTime aStart, LocalDateTime aEnd, LocalDateTime bStart, LocalDateTime bEnd) {
        if (aStart == null || aEnd == null) return 0;
        LocalDateTime s = aStart.isAfter(bStart) ? aStart : bStart;
        LocalDateTime e = aEnd.isBefore(bEnd) ? aEnd : bEnd;
        return s.isBefore(e) ? Duration.between(s, e).getSeconds() : 0;
    }
}
