package com.academy.web;

import com.academy.service.WithdrawService;
import com.academy.domain.Member;
import com.academy.dto.EmailForm;
import com.academy.dto.PasswordChangeForm;
import com.academy.exception.BusinessException;
import com.academy.security.LoginMember;
import com.academy.service.AccountService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 마이페이지 - 내 정보 관리 (이메일, 비밀번호).
 */
@Controller
public class AccountController {

    private final AccountService accountService;
    private final WithdrawService withdrawService;

    public AccountController(AccountService accountService, WithdrawService withdrawService) {
        this.accountService = accountService;
        this.withdrawService = withdrawService;
    }

    /** 회원 탈퇴: 비밀번호 확인 → 개인 정보 지우기 → 로그아웃 → 첫 화면 */
    @PostMapping("/me/withdraw")
    public String withdraw(@AuthenticationPrincipal LoginMember me,
                           @RequestParam(name = "password", required = false) String password,
                           @RequestParam(name = "agree", required = false) String agree,
                           jakarta.servlet.http.HttpServletRequest request, RedirectAttributes redirect)
            throws jakarta.servlet.ServletException {
        if (agree == null) {
            redirect.addFlashAttribute("toastError", "안내를 읽고 동의에 체크해 주세요.");
            return "redirect:/me/account#withdraw";
        }
        try {
            withdrawService.withdraw(me.getId(), password);
        } catch (BusinessException e) {
            redirect.addFlashAttribute("toastError", e.getMessage());
            return "redirect:/me/account#withdraw";
        }
        request.logout();
        redirect.addFlashAttribute("toast", "탈퇴했어요. 그동안 노크턴과 함께해 줘서 고마워요.");
        return "redirect:/";
    }

    @GetMapping("/me/account")
    public String account(@AuthenticationPrincipal LoginMember me, Model model) {
        Member m = accountService.get(me.getId());
        EmailForm emailForm = new EmailForm();
        emailForm.setEmail(m.getEmail());
        model.addAttribute("emailForm", emailForm);
        model.addAttribute("pwForm", new PasswordChangeForm());
        model.addAttribute("member", m);
        return "me/account";
    }

    @PostMapping("/me/email")
    public String changeEmail(@Valid @ModelAttribute("emailForm") EmailForm form, BindingResult binding,
                              @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (!binding.hasErrors() && accountService.isEmailUsedByOther(me.getId(), form.getEmail())) {
            binding.rejectValue("email", "duplicate", "이미 다른 마법사가 쓰는 이메일이에요.");
        }
        if (binding.hasErrors()) {
            model.addAttribute("pwForm", new PasswordChangeForm());
            model.addAttribute("member", accountService.get(me.getId()));
            return "me/account";
        }
        accountService.changeEmail(me.getId(), form.getEmail());
        redirect.addFlashAttribute("toast", "이메일을 바꿨어요.");
        return "redirect:/me/account";
    }

    /** 비밀번호만 바꾸는 화면 (임시 비밀번호로 로그인하면 여기로 강제 이동) */
    @GetMapping("/me/password")
    public String passwordForm(@AuthenticationPrincipal LoginMember me, Model model) {
        model.addAttribute("pwForm", new PasswordChangeForm());
        model.addAttribute("forced", me.isMustChangePassword());
        return "me/password";
    }

    @PostMapping("/me/password")
    public String changePassword(@Valid @ModelAttribute("pwForm") PasswordChangeForm form, BindingResult binding,
                                 @RequestParam(name = "back", required = false) String back,
                                 @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (form.getCurrentPassword() == null || form.getCurrentPassword().isBlank()) {
            binding.rejectValue("currentPassword", "required", "지금 비밀번호를 적어 주세요.");
        }
        if (!binding.hasFieldErrors("newPasswordConfirm") && !form.passwordsMatch()) {
            binding.rejectValue("newPasswordConfirm", "mismatch", "새 비밀번호가 서로 달라요.");
        }
        if (!binding.hasErrors()) {
            try {
                accountService.changePassword(me.getId(), form.getCurrentPassword(),
                        form.getNewPassword(), form.getNewPasswordConfirm());
            } catch (BusinessException e) {
                String field = e.getMessage().startsWith("지금 비밀번호") ? "currentPassword" : "newPassword";
                binding.rejectValue(field, "rejected", e.getMessage());
            }
        }
        boolean fromAccount = "account".equals(back) && !me.isMustChangePassword();
        if (binding.hasErrors()) {
            form.setCurrentPassword(null);    // 비밀번호는 다시 채워 보여 주지 않는다
            form.setNewPassword(null);
            form.setNewPasswordConfirm(null);
            if (fromAccount) {
                Member m = accountService.get(me.getId());
                EmailForm emailForm = new EmailForm();
                emailForm.setEmail(m.getEmail());
                model.addAttribute("emailForm", emailForm);
                model.addAttribute("member", m);
                return "me/account";
            }
            model.addAttribute("forced", me.isMustChangePassword());
            return "me/password";
        }
        boolean wasForced = me.isMustChangePassword();
        me.setMustChangePassword(false);    // 세션의 로그인 정보도 바로 풀어 준다
        redirect.addFlashAttribute("toast", "새 비밀번호로 바꿨어요.");
        return wasForced ? "redirect:/castle" : "redirect:/me/account";
    }
}
