package com.academy.web;

import com.academy.domain.AvatarLook;
import com.academy.domain.Member;
import com.academy.domain.OnboardingStep;
import com.academy.dto.AvatarForm;
import com.academy.dto.OnboardingDtos.WandView;
import com.academy.exception.BusinessException;
import com.academy.security.LoginMember;
import com.academy.service.MemberService;
import com.academy.service.OnboardingService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 입학 준비 화면들: ① 캐릭터 만들기 → ② 말하는 모자(기숙사 배정) → ③ 부엉이 소포 + 지팡이 → 성으로!
 * 그리고 나중에 지팡이만 다시 고르는 /me/wand.
 *
 * 역할: /welcome/** 화면을 열고, 지금 단계가 아닌 주소로 오면 알맞은 단계로 다시 보낸다(새로고침해도 이어 하기).
 * 누가 부르나: 브라우저. 가입 직후 AuthController 가 /welcome/character 로 보내고,
 *             OnboardingInterceptor 가 다른 화면에 가려는 새 입학생을 여기로 돌려보낸다.
 * 누구를 부르나: OnboardingService(단계, 캐릭터 저장), MemberService → templates/welcome/character.html, welcome/ceremony.html
 */
@Controller
public class OnboardingPageController {

    private final OnboardingService onboardingService;
    private final MemberService memberService;

    public OnboardingPageController(OnboardingService onboardingService, MemberService memberService) {
        this.onboardingService = onboardingService;
        this.memberService = memberService;
    }

    /** 지금 단계로 보내기 */
    @GetMapping("/welcome")
    public String welcome(@AuthenticationPrincipal LoginMember me) {
        OnboardingStep s = onboardingService.step(me.getId());
        return "redirect:" + (s == null ? "/castle" : s.getPath());
    }

    /** ① 캐릭터 만들기 (교복은 아직 색이 없음) */
    @GetMapping("/welcome/character")
    public String character(@AuthenticationPrincipal LoginMember me, Model model) {
        OnboardingStep s = onboardingService.step(me.getId());
        if (s != OnboardingStep.CHARACTER) return "redirect:/welcome";
        Member m = memberService.get(me.getId());
        model.addAttribute("form", AvatarForm.from(m));
        addAvatarOptions(model, m);
        return "welcome/character";
    }

    @PutMapping("/welcome/character")
    public String saveCharacter(@Valid @ModelAttribute("form") AvatarForm form, BindingResult binding,
                                @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            addAvatarOptions(model, memberService.get(me.getId()));
            return "welcome/character";
        }
        try {
            onboardingService.saveCharacter(me.getId(), form);
        } catch (BusinessException e) {
            redirect.addFlashAttribute("toastError", e.getMessage());
        }
        return "redirect:/welcome";
    }

    /** ② 연회장: 말하는 모자 */
    @GetMapping("/welcome/sorting")
    public String sorting(@AuthenticationPrincipal LoginMember me, Model model) {
        return ceremony(me, model, OnboardingStep.SORTING);
    }

    /** ③ 같은 연회장: 부엉이 소포 + 지팡이 고르기 */
    @GetMapping("/welcome/wand")
    public String wand(@AuthenticationPrincipal LoginMember me, Model model) {
        return ceremony(me, model, OnboardingStep.WAND);
    }

    private String ceremony(LoginMember me, Model model, OnboardingStep want) {
        OnboardingStep s = onboardingService.step(me.getId());
        if (s != want) return "redirect:/welcome";
        Member m = memberService.get(me.getId());
        model.addAttribute("member", m);
        model.addAttribute("me", com.academy.dto.ApiResponses.MemberSummary.of(m));
        model.addAttribute("stage", want.name());
        model.addAttribute("mode", "ceremony");
        model.addAttribute("wand", WandView.of(m.getWand()));
        return "welcome/ceremony";
    }

    /** 입학 준비 끝 → 환영 토스트와 함께 성으로 */
    @GetMapping("/welcome/done")
    public String done(@AuthenticationPrincipal LoginMember me, RedirectAttributes redirect) {
        Member m = memberService.get(me.getId());
        if (m.currentOnboardingStep() != null) return "redirect:/welcome";
        redirect.addFlashAttribute("toast", m.getHouse().getCrest() + " " + m.getHouse().getLabel() + "에 온 걸 환영해요!");
        return "redirect:/castle";
    }

    /** 나중에 지팡이만 다시 고르기 (부엉이 연출 없이 같은 창) */
    @GetMapping("/me/wand")
    public String changeWand(@AuthenticationPrincipal LoginMember me, Model model) {
        Member m = memberService.get(me.getId());
        if (m.getHouse() == null) return "redirect:/welcome";
        model.addAttribute("member", m);
        model.addAttribute("me", com.academy.dto.ApiResponses.MemberSummary.of(m));
        model.addAttribute("stage", "WAND");
        model.addAttribute("mode", "change");
        model.addAttribute("wand", WandView.of(m.getWand()));
        return "welcome/ceremony";
    }

    private void addAvatarOptions(Model model, Member m) {
        model.addAttribute("member", m);
        model.addAttribute("hats", AvatarLook.HATS);
        model.addAttribute("hairs", AvatarLook.HAIRS);
        model.addAttribute("eyesList", AvatarLook.EYES);
        model.addAttribute("accessories", AvatarLook.ACCESSORIES);
    }
}
