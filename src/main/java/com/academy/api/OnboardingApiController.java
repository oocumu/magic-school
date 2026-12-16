package com.academy.api;

import com.academy.dto.OnboardingDtos.QuestionView;
import com.academy.dto.OnboardingDtos.SortingRequest;
import com.academy.dto.OnboardingDtos.SortingResponse;
import com.academy.dto.OnboardingDtos.StateView;
import com.academy.dto.OnboardingDtos.WandOptions;
import com.academy.dto.OnboardingDtos.WandRequest;
import com.academy.dto.OnboardingDtos.WandView;
import com.academy.security.LoginMember;
import com.academy.service.OnboardingService;
import com.academy.service.SortingService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 입학 준비 REST API: 모자 질문 받기 → 답 보내기(서버가 배정) → 지팡이 저장.
 *
 * 역할: /api/onboarding/** JSON 창구. 질문에는 점수가 없고, 배정 계산은 전부 서버(SortingService)에서 한다.
 * 누가 부르나: onboarding.js (입학식 화면 /welcome/sorting·/welcome/wand, 지팡이 바꾸기 /me/wand)
 * 누구를 부르나: OnboardingService, SortingService
 */
@RestController
@RequestMapping("/api/onboarding")
public class OnboardingApiController {

    private final OnboardingService onboardingService;
    private final SortingService sortingService;

    public OnboardingApiController(OnboardingService onboardingService, SortingService sortingService) {
        this.onboardingService = onboardingService;
        this.sortingService = sortingService;
    }

    /** 지금 단계 (CHARACTER / SORTING / WAND / DONE) */
    @GetMapping("/state")
    public StateView state(@AuthenticationPrincipal LoginMember me) {
        return onboardingService.state(me.getId());
    }

    /** 모자의 질문 6개 (점수 없이 글자만) */
    @GetMapping("/questions")
    public List<QuestionView> questions() {
        return sortingService.questions().stream().map(QuestionView::of).toList();
    }

    /** 답을 보내면 서버가 기숙사를 정해서 저장하고 결과를 돌려준다 */
    @PostMapping("/sorting")
    public SortingResponse sorting(@Valid @RequestBody SortingRequest req, @AuthenticationPrincipal LoginMember me) {
        return onboardingService.sort(me.getId(), req.answers());
    }

    /** 지팡이 선택지 목록 */
    @GetMapping("/wand-options")
    public WandOptions wandOptions() {
        return WandOptions.all();
    }

    /** 지팡이 저장 (입학 준비의 마지막 단계, 나중에 바꿀 때도 같은 주소) */
    @PostMapping("/wand")
    public WandView wand(@Valid @RequestBody WandRequest req, @AuthenticationPrincipal LoginMember me) {
        return onboardingService.saveWand(me.getId(), req);
    }
}
