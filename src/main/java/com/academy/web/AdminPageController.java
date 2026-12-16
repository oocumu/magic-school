package com.academy.web;

import com.academy.exception.BusinessException;
import com.academy.security.LoginMember;
import com.academy.service.SignupCodeService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 관리자 화면: 입학 추천 코드 발급/목록/사용 중지. (SecurityConfig 에서 /admin/** 는 ADMIN 만)
 *
 * 역할: 관리자 화면: 입학 추천 코드 발급/목록/사용 중지 (/admin/codes).
 * 누가 부르나: 브라우저(관리자) → SecurityConfig 가 ADMIN 만 통과시킴
 * 누구를 부르나: SignupCodeService → templates/admin/codes.html
 */
@Controller
@RequestMapping("/admin")
public class AdminPageController {

    private final SignupCodeService signupCodeService;

    public AdminPageController(SignupCodeService signupCodeService) {
        this.signupCodeService = signupCodeService;
    }

    @GetMapping("/codes")
    public String codes(Model model) {
        model.addAttribute("codes", signupCodeService.list());
        return "admin/codes";
    }

    @PostMapping("/codes")
    public String issue(@AuthenticationPrincipal LoginMember me,
                        @RequestParam(name = "memo", required = false) String memo,
                        @RequestParam(name = "maxUses", defaultValue = "1") int maxUses,
                        @RequestParam(name = "days", defaultValue = "7") int days,
                        RedirectAttributes redirect) {
        try {
            var code = signupCodeService.issue(me.getId(), memo, maxUses, days);
            redirect.addFlashAttribute("newCode", code.getCode());
        } catch (BusinessException e) {
            redirect.addFlashAttribute("toastError", e.getMessage());
        }
        return "redirect:/admin/codes";
    }

    @PostMapping("/codes/{id}/revoke")
    public String revoke(@AuthenticationPrincipal LoginMember me, @PathVariable("id") Long id,
                         RedirectAttributes redirect) {
        signupCodeService.revoke(me.getId(), id);
        redirect.addFlashAttribute("toast", "추천 코드를 더 이상 쓸 수 없게 막았어요.");
        return "redirect:/admin/codes";
    }
}
