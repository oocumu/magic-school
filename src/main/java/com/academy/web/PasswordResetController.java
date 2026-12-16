package com.academy.web;

import com.academy.dto.PasswordChangeForm;
import com.academy.exception.BusinessException;
import com.academy.service.PasswordResetService;
import jakarta.validation.Valid;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 비밀번호 찾기 (스스로 재설정).
 *
 * 역할: "비밀번호를 잊으셨나요?" 요청 폼과, 메일로 받은 링크에서 새 비밀번호를 정하는 화면.
 * 누가 부르나: 브라우저(비회원) — 로그인 화면의 링크, 메일 속 링크. SecurityConfig 에서 permitAll
 * 누구를 부르나: PasswordResetService → templates/auth/forgot.html, auth/reset.html
 */
@Controller
public class PasswordResetController {

    private final PasswordResetService resetService;

    public PasswordResetController(PasswordResetService resetService) {
        this.resetService = resetService;
    }

    @GetMapping("/password/forgot")
    public String forgotForm() {
        return "auth/forgot";
    }

    /** 계정이 있든 없든 항상 같은 안내 (계정 존재 여부를 알려 주지 않기 위해) */
    @PostMapping("/password/forgot")
    public String forgot(@RequestParam(name = "identifier", required = false) String identifier,
                         RedirectAttributes redirect) {
        resetService.request(identifier);
        redirect.addFlashAttribute("sent", true);
        return "redirect:/password/forgot";
    }

    @GetMapping("/password/reset")
    public String resetForm(@RequestParam(name = "token", required = false) String token, Model model) {
        PasswordChangeForm form = new PasswordChangeForm();
        form.setToken(token);
        model.addAttribute("pwForm", form);
        model.addAttribute("valid", resetService.isValid(token));
        return "auth/reset";
    }

    @PostMapping("/password/reset")
    public String reset(@Valid @ModelAttribute("pwForm") PasswordChangeForm form, BindingResult binding,
                        Model model, RedirectAttributes redirect) {
        if (!binding.hasFieldErrors("newPasswordConfirm") && !form.passwordsMatch()) {
            binding.rejectValue("newPasswordConfirm", "mismatch", "새 비밀번호가 서로 달라요.");
        }
        if (!binding.hasErrors()) {
            try {
                resetService.reset(form.getToken(), form.getNewPassword(), form.getNewPasswordConfirm());
                redirect.addFlashAttribute("resetDone", true);
                return "redirect:/login";
            } catch (BusinessException e) {
                binding.reject("rejected", e.getMessage());
            }
        }
        form.setNewPassword(null);
        form.setNewPasswordConfirm(null);
        model.addAttribute("valid", resetService.isValid(form.getToken()));
        return "auth/reset";
    }
}
