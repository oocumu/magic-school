package com.academy.dto;

import com.academy.domain.SortingQuestion;
import com.academy.domain.Wand;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.util.List;
import java.util.Map;

/**
 * 입학 준비(캐릭터 → 기숙사 배정 → 지팡이) REST API 의 요청/응답 모양.
 *
 * 역할: /api/onboarding/** JSON 모양 모음(record). 질문 응답에는 점수(가중치)가 절대 들어가지 않는다.
 * 누가 부르나: OnboardingApiController, OnboardingService → 브라우저 onboarding.js
 * 누구를 부르나: SortingQuestion, Wand
 */
public final class OnboardingDtos {
    private OnboardingDtos() { }

    /** 질문 하나 (점수 없이 글자만) */
    public record QuestionView(int no, String prompt, List<AnswerView> answers) {
        public static QuestionView of(SortingQuestion q) {
            return new QuestionView(q.ordinal() + 1, q.getPrompt(),
                    q.getAnswers().stream().map(a -> new AnswerView(a.text(), a.reaction())).toList());
        }
    }
    public record AnswerView(String text, String reaction) { }

    /** POST /api/onboarding/sorting 본문: 질문 순서대로 고른 답 번호(0부터) */
    public record SortingRequest(@NotNull(message = "답을 보내 주세요.") List<Integer> answers) { }

    /** 배정 결과: house = 최종 기숙사, scoredHouse = 점수만 봤을 때, honored = 희망 기숙사를 들어줬는지 */
    public record SortingResponse(String house, String label, String color, String crest, String description,
                                  String scoredHouse, String scoredLabel, boolean honored, boolean preferred,
                                  String next) { }

    /** POST /api/onboarding/wand 본문 */
    public record WandRequest(
            @NotNull(message = "나무를 골라 주세요.") String wood,
            @NotNull(message = "심을 골라 주세요.") String core,
            @NotNull(message = "길이를 골라 주세요.") @Min(value = 9, message = "길이는 9~14인치예요.") @Max(value = 14, message = "길이는 9~14인치예요.") Integer length,
            @NotNull(message = "색을 골라 주세요.") @Pattern(regexp = "^#[0-9a-fA-F]{6}$", message = "색은 #RRGGBB 형식이에요.") String color,
            @NotNull(message = "손잡이를 골라 주세요.") String handle) { }

    /** 지팡이 (JSON). wizard.js 의 options.wand 와 같은 모양 */
    public record WandView(String wood, String core, int length, String color, String handle,
                           String woodLabel, String coreLabel, String handleLabel) {
        public static WandView of(Wand w) {
            if (w == null) return null;
            return new WandView(w.getWood(), w.getCore(), w.getLength(), w.getColor(), w.getHandle(),
                    w.getWoodLabel(), w.getCoreLabel(), w.getHandleLabel());
        }
    }

    /** 지팡이 고르기 창에 필요한 선택지 목록 */
    public record WandOptions(List<Wand.Option> woods, List<Wand.Option> cores, List<Wand.Option> handles,
                              List<String> colors, int minLength, int maxLength) {
        public static WandOptions all() {
            return new WandOptions(Wand.WOODS, Wand.CORES, Wand.HANDLES, Wand.COLORS, Wand.MIN_LENGTH, Wand.MAX_LENGTH);
        }
    }

    /** 지금 단계 (새로고침해도 이어 하기) */
    public record StateView(String step, String house, String preferredHouse, WandView wand, Map<String, String> houseColors) { }
}
