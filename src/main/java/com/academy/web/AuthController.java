package com.academy.web;

import com.academy.domain.House;
import com.academy.dto.SignupForm;
import com.academy.exception.BusinessException;
import com.academy.service.MemberService;
import com.academy.service.SignupCodeService;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 로그인 화면 / 회원가입.
 * (로그인 POST 처리 자체는 Spring Security 가 SecurityConfig 설정대로 해 준다)
 *
 * 역할: 로그인 화면(GET /login)과 회원가입(GET·POST /signup). 로그인 POST 는 Spring Security 가 처리.
 * 누가 부르나: 브라우저(비회원)
 * 누구를 부르나: SignupCodeService.isUsable, MemberService.signup → templates/auth/login.html, signup.html
 */
@Controller
public class AuthController {

    private final MemberService memberService;
    private final SignupCodeService signupCodeService;

    public AuthController(MemberService memberService, SignupCodeService signupCodeService) {
        this.memberService = memberService;
        this.signupCodeService = signupCodeService;
    }

    @ModelAttribute("houses")
    public House[] houses() { return House.values(); }

    @GetMapping("/login")
    public String loginPage() {
        return "auth/login";
    }

    @GetMapping("/signup")
    public String signupForm(Model model) {
        model.addAttribute("form", new SignupForm());
        return "auth/signup";
    }

    @PostMapping("/signup")
    public String signup(@Valid @ModelAttribute("form") SignupForm form, BindingResult binding,
                         RedirectAttributes redirect, jakarta.servlet.http.HttpServletRequest request) {
        // 1) 어노테이션 검증(@NotBlank 등) 외에 직접 하는 검증
        if (form.getSignupCode() != null && !form.getSignupCode().isBlank()
                && !signupCodeService.isUsable(form.getSignupCode())) {
            binding.rejectValue("signupCode", "invalid", "쓸 수 없는 추천 코드예요. 관리자에게 받은 코드를 확인해 주세요.");
        }
        if (!form.passwordsMatch()) {
            binding.rejectValue("passwordConfirm", "mismatch", "비밀번호가 서로 달라요.");
        }
        if (!form.isLetHatChoose() && form.getHouse() == null) {
            binding.rejectValue("house", "required", "기숙사를 골라 주세요. (모자에게 맡겨도 돼요)");
        }
        if (form.getUsername() != null && memberService.isUsernameTaken(form.getUsername())) {
            binding.rejectValue("username", "duplicate", "이미 사용 중인 아이디예요.");
        }
        if (form.getEmail() != null && memberService.isEmailTaken(form.getEmail())) {
            binding.rejectValue("email", "duplicate", "이미 등록된 이메일이에요. 비밀번호를 잊었다면 로그인 화면에서 찾아 주세요.");
        }
        // 2) 하나라도 틀렸으면 입력값을 유지한 채 폼으로 돌아간다
        if (binding.hasErrors()) {
            return "auth/signup";
        }
        try {
            memberService.signup(form);
        } catch (BusinessException e) {
            binding.rejectValue(e.getMessage().contains("추천 코드") ? "signupCode" : "username", "rejected", e.getMessage());
            return "auth/signup";
        }
        // 가입하자마자 로그인 → 입학 준비(캐릭터 → 기숙사 배정 → 지팡이)로. 실패하면 예전처럼 로그인 화면으로
        try {
            request.login(form.getUsername(), form.getPassword());
            return "redirect:/welcome/character";
        } catch (jakarta.servlet.ServletException e) {
            redirect.addFlashAttribute("joined", form.getNickname());
            return "redirect:/login";   // PRG 패턴: 새로고침해도 다시 가입되지 않게
        }
    }
}
