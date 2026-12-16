package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.SortingQuestion;
import com.academy.exception.BusinessException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * 말하는 모자의 계산: 답 6개 → 기숙사별 점수 → 배정 기숙사.
 * DB 를 쓰지 않는 순수 계산이라 단위 테스트하기 쉽다(SortingServiceTest).
 *
 * 역할: 점수 합산 + 동점 처리. 규칙 ① 점수가 가장 큰 기숙사 ② 동점이면 가입 때 고른 희망 기숙사 ③ 그래도 동점이면 무작위.
 *       단, 희망 기숙사가 있으면 모자가 그 마음을 존중해서 최종 결과는 희망 기숙사가 된다(honored=true).
 * 누가 부르나: OnboardingService.sort
 * 누구를 부르나: SortingQuestion(점수표)
 */
@Service
public class SortingService {

    /** 계산 결과: 최종 기숙사, 점수만으로 고른 기숙사, 희망을 들어줬는지, 기숙사별 점수 */
    public record Result(House house, House scoredHouse, boolean honored, Map<House, Integer> scores) { }

    private final Random random;

    public SortingService() { this(new Random()); }

    /** 테스트에서 무작위를 고정하려고 Random 을 받는 생성자 */
    public SortingService(Random random) { this.random = random; }

    public List<SortingQuestion> questions() { return List.of(SortingQuestion.values()); }

    /**
     * @param answers   질문 순서대로 고른 답 번호(0부터). 개수와 범위가 틀리면 400
     * @param preferred 가입 때 직접 고른 기숙사 (없으면 null)
     */
    public Result sort(List<Integer> answers, House preferred) {
        SortingQuestion[] qs = SortingQuestion.values();
        if (answers == null || answers.size() != qs.length) {
            throw new BusinessException("질문 " + qs.length + "개에 모두 답해 주세요.");
        }
        Map<House, Integer> scores = new EnumMap<>(House.class);
        for (House h : House.values()) scores.put(h, 0);
        for (int i = 0; i < qs.length; i++) {
            Integer pick = answers.get(i);
            List<SortingQuestion.Answer> options = qs[i].getAnswers();
            if (pick == null || pick < 0 || pick >= options.size()) {
                throw new BusinessException((i + 1) + "번 질문의 답이 올바르지 않아요.");
            }
            SortingQuestion.Answer a = options.get(pick);
            for (House h : House.values()) scores.merge(h, a.weight(h), Integer::sum);
        }
        int best = scores.values().stream().mapToInt(Integer::intValue).max().orElse(0);
        List<House> tied = new ArrayList<>();
        for (House h : House.values()) if (scores.get(h) == best) tied.add(h);
        House scored = tied.size() == 1 ? tied.get(0)
                : (preferred != null && tied.contains(preferred)) ? preferred
                : tied.get(random.nextInt(tied.size()));
        if (preferred != null) {
            return new Result(preferred, scored, preferred != scored, scores);
        }
        return new Result(scored, scored, false, scores);
    }
}
