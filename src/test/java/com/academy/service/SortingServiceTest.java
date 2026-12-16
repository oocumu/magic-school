package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.SortingQuestion;
import com.academy.exception.BusinessException;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

/** 말하는 모자 계산: 점수 합산, 동점 처리(희망 → 무작위), 잘못된 답 → 400 */
class SortingServiceTest {

    private final SortingService service = new SortingService(new Random(7));

    /** 모든 질문에서 그 기숙사 점수가 가장 큰 답을 고른다 */
    private static List<Integer> answersFavoring(House h) {
        List<Integer> picks = new ArrayList<>();
        for (SortingQuestion q : SortingQuestion.values()) {
            int best = 0;
            for (int i = 1; i < q.getAnswers().size(); i++) {
                if (q.getAnswers().get(i).weight(h) > q.getAnswers().get(best).weight(h)) best = i;
            }
            picks.add(best);
        }
        return picks;
    }

    /** 최고점이 둘 이상 나오는 답 조합을 하나 찾는다 (점수표가 바뀌어도 테스트가 유지되게) */
    private static List<Integer> findTiedAnswers() {
        SortingQuestion[] qs = SortingQuestion.values();
        int total = 1;
        for (SortingQuestion q : qs) total *= q.getAnswers().size();
        for (int code = 0; code < total; code++) {
            List<Integer> picks = new ArrayList<>();
            int c = code;
            int[] s = new int[House.values().length];
            for (SortingQuestion q : qs) {
                int n = q.getAnswers().size();
                int pick = c % n;
                c /= n;
                picks.add(pick);
                for (House h : House.values()) s[h.ordinal()] += q.getAnswers().get(pick).weight(h);
            }
            int best = Arrays.stream(s).max().orElse(0);
            if (Arrays.stream(s).filter(v -> v == best).count() > 1) return picks;
        }
        throw new IllegalStateException("동점 조합이 없음");
    }

    @Test
    void eachHouseCanBeReachedByItsAnswers() {
        for (House h : House.values()) {
            SortingService.Result r = service.sort(answersFavoring(h), null);
            assertEquals(h, r.house(), "답이 " + h + " 쪽이면 " + h + " 배정");
            assertEquals(h, r.scoredHouse());
            assertFalse(r.honored());
            assertEquals(18, r.scores().get(h));
        }
    }

    @Test
    void preferredHouseIsHonoredAndScoredHouseIsKept() {
        SortingService.Result r = service.sort(answersFavoring(House.STAR), House.FOREST);
        assertEquals(House.FOREST, r.house());
        assertEquals(House.STAR, r.scoredHouse());
        assertTrue(r.honored());
    }

    @Test
    void tieGoesToPreferredHouse() {
        List<Integer> picks = findTiedAnswers();
        SortingService.Result anyRes = service.sort(picks, null);
        int best = anyRes.scores().values().stream().mapToInt(Integer::intValue).max().orElseThrow();
        List<House> tied = anyRes.scores().entrySet().stream().filter(e -> e.getValue() == best).map(e -> e.getKey()).toList();
        assertTrue(tied.size() > 1, "동점 상황이어야 함: " + anyRes.scores());
        House pref = tied.get(tied.size() - 1);
        SortingService.Result r = service.sort(picks, pref);
        assertEquals(pref, r.scoredHouse(), "동점이면 희망 기숙사");
        assertFalse(r.honored());
    }

    @Test
    void tieWithoutPreferenceIsRandomAmongTied() {
        List<Integer> picks = findTiedAnswers();
        for (int seed = 0; seed < 20; seed++) {
            SortingService.Result r = new SortingService(new Random(seed)).sort(picks, null);
            int best = r.scores().values().stream().mapToInt(Integer::intValue).max().orElseThrow();
            assertEquals(best, r.scores().get(r.house()), "무작위라도 최고점 기숙사 중에서");
        }
    }

    @Test
    void invalidAnswersAreRejectedWith400() {
        int n = SortingQuestion.values().length;
        assertBadRequest(null);
        assertBadRequest(List.of(0, 1));
        List<Integer> outOfRange = new ArrayList<>(answersFavoring(House.MOON));
        outOfRange.set(2, 9);
        assertBadRequest(outOfRange);
        List<Integer> negative = new ArrayList<>(answersFavoring(House.MOON));
        negative.set(0, -1);
        assertBadRequest(negative);
        List<Integer> withNull = new ArrayList<>(answersFavoring(House.MOON));
        withNull.set(n - 1, null);
        assertBadRequest(withNull);
    }

    private void assertBadRequest(List<Integer> answers) {
        BusinessException e = assertThrows(BusinessException.class, () -> service.sort(answers, null));
        assertEquals(400, e.getStatus());
    }
}
