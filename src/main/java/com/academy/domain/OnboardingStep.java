package com.academy.domain;

/**
 * 새 입학생 준비 단계. member.onboarding_step 에 이름으로 저장되고, 다 끝나면 null.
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
