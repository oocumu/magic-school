package com.academy.web;

import com.academy.domain.House;
import com.academy.dto.SignupForm;
import com.academy.exception.BusinessException;
import com.academy.service.MemberService;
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
 */
@Controller
public class AuthController {

    private final MemberService memberService;

    public AuthController(MemberService memberService) { this.memberService = memberService; }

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
                         RedirectAttributes redirect) {
        // 1) 어노테이션 검증(@NotBlank 등) 외에 직접 하는 검증
        if (!form.passwordsMatch()) {
            binding.rejectValue("passwordConfirm", "mismatch", "비밀번호가 서로 달라요.");
        }
        if (form.getUsername() != null && memberService.isUsernameTaken(form.getUsername())) {
            binding.rejectValue("username", "duplicate", "이미 사용 중인 아이디예요.");
        }
        // 2) 하나라도 틀렸으면 입력값을 유지한 채 폼으로 돌아간다
        if (binding.hasErrors()) {
            return "auth/signup";
        }
        try {
            memberService.signup(form);
        } catch (BusinessException e) {
            binding.rejectValue("username", "duplicate", e.getMessage());
            return "auth/signup";
        }
        redirect.addFlashAttribute("joined", form.getNickname());
        return "redirect:/login";   // PRG 패턴: 새로고침해도 다시 가입되지 않게
    }
}
