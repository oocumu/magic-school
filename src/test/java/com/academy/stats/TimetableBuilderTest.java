package com.academy.stats;

import com.academy.domain.TaskCategory;
import com.academy.stats.TimetableBuilder.Span;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 10분 단위 하루 표 계산 규칙 검증 */
class TimetableBuilderTest {

    private final LocalDateTime day = LocalDateTime.of(2026, 12, 1, 0, 0);
    private LocalDateTime t(int h, int m) { return day.plusHours(h).plusMinutes(m); }

    @Test
    void 집중한_칸은_종류_글자로_채워진다() {
        var r = TimetableBuilder.build(day,
                List.of(new Span(t(9, 0), t(9, 30), TaskCategory.CODING)),
                List.of(Span.of(t(9, 0), t(9, 30))), List.of());
        assertEquals("CCC", r.slots().substring(54, 57));    // 9:00 = 54번째 칸
        assertEquals(30 * 60, r.focusSeconds());
        assertEquals(30 * 60L, r.byCategory().get("CODING"));
    }

    @Test
    void 방에만_있던_칸은_점_자리비움은_빈칸() {
        var r = TimetableBuilder.build(day, List.of(),
                List.of(Span.of(t(10, 0), t(10, 40))),
                List.of(Span.of(t(10, 20), t(10, 40))));
        assertEquals("..--", r.slots().substring(60, 64));
    }

    @Test
    void 오분_미만이면_빈칸_가장_오래한_종류가_이긴다() {
        var r = TimetableBuilder.build(day,
                List.of(new Span(t(11, 0), t(11, 4), TaskCategory.STUDY),       // 4분 → 빈칸
                        new Span(t(11, 10), t(11, 14), TaskCategory.STUDY),     // 4분 공부
                        new Span(t(11, 14), t(11, 20), TaskCategory.READING)),  // 6분 독서 → R
                List.of(), List.of());
        assertEquals("-R", r.slots().substring(66, 68));
        assertEquals(144, r.slots().length());
    }
}
