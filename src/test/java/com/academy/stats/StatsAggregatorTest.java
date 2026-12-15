package com.academy.stats;

import com.academy.domain.AlchemyItem;
import com.academy.domain.AlchemyLog;
import com.academy.domain.House;
import com.academy.domain.Member;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** 통계 프로그램의 핵심 계산(구간 자르기, 스윕 라인)을 검증하는 단위 테스트 */
class StatsAggregatorTest {

    @Test
    void 정각을_넘는_집중은_시간칸마다_나눠_담긴다() {
        LocalDateTime day = LocalDateTime.of(2026, 12, 1, 0, 0);
        long[] perHour = StatsAggregator.splitByHour(day.plusHours(9).plusMinutes(40), day.plusHours(10).plusMinutes(20), day);
        assertEquals(20 * 60, perHour[9]);
        assertEquals(20 * 60, perHour[10]);
        assertEquals(0, perHour[11]);
    }

    @Test
    void 자정을_넘는_집중은_오늘_몫만_센다() {
        LocalDateTime day = LocalDateTime.of(2026, 12, 1, 0, 0);
        long[] perHour = StatsAggregator.splitByHour(day.minusMinutes(30), day.plusMinutes(15), day);
        assertEquals(15 * 60, perHour[0]);
    }

    @Test
    void 스윕라인으로_동시_접속_최대치를_구한다() {
        List<long[]> ev = new ArrayList<>();
        // A: 0~100, B: 50~150, C: 100~200  → 최대 2명 (100초에 A가 나가고 C가 들어옴)
        for (long[] iv : new long[][]{{0, 100}, {50, 150}, {100, 200}}) {
            ev.add(new long[]{iv[0], 1});
            ev.add(new long[]{iv[1], -1});
        }
        assertEquals(2, StatsAggregator.peakConcurrent(ev));
    }

    @Test
    void 물약_경제는_공방_로그를_행동별로_더한다() {
        Member m = new Member("luna", "x", "루나", House.MOON);
        StatsAggregator.AlchemyDay day = new StatsAggregator.AlchemyDay();
        day.add(new AlchemyLog(m, AlchemyLog.Action.GATHER, AlchemyItem.TOADSTOOL, 2, 0, "FOREST_MUSHROOM#1"));
        day.add(new AlchemyLog(m, AlchemyLog.Action.GATHER, AlchemyItem.TOADSTOOL, 1, 0, "FOREST_MUSHROOM#2"));
        day.add(new AlchemyLog(m, AlchemyLog.Action.GATHER, AlchemyItem.LAVENDER, 1, 0, "COURTYARD_HERB#1"));
        day.add(new AlchemyLog(m, AlchemyLog.Action.BREW, AlchemyItem.SLEEP_POTION, 2, 0, "완벽 91"));
        day.add(new AlchemyLog(m, AlchemyLog.Action.BREW, AlchemyItem.FAILED_POTION, 1, 0, "실패 12"));
        day.add(new AlchemyLog(m, AlchemyLog.Action.SELL, AlchemyItem.SLEEP_POTION, 2, 44, null));
        day.add(new AlchemyLog(m, AlchemyLog.Action.BUY, AlchemyItem.SPRING_WATER, 3, -12, null));

        assertEquals(4, day.gathered);
        assertEquals(3, day.brewed);
        assertEquals(1, day.perfect);
        assertEquals(1, day.failed);
        assertEquals(44, day.earned);
        assertEquals(12, day.spent);
        assertEquals("TOADSTOOL", day.topIngredient());
    }
}
