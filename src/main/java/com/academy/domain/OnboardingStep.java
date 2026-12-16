package com.academy.domain;

/**
 * 새 입학생 준비 단계. member.onboarding_step 에 이름으로 저장되고, 다 끝나면 null.
 *
 * 역할: 입학 준비 순서(캐릭터 → 기숙사 배정 → 지팡이) 목록과 각 단계 화면 주소.
 * 누가 부르나: Member(필드), OnboardingService(단계 넘기기), OnboardingInterceptor(어디로 보낼지)
 * 누구를 부르나: 없음
 */
public enum OnboardingStep {
    CHARACTER("/welcome/character"),
    SORTING("/welcome/sorting"),
    WAND("/welcome/wand");

    private final String path;

    OnboardingStep(String path) { this.path = path; }

    /** 이 단계 화면 주소 */
    public String getPath() { return path; }
}
