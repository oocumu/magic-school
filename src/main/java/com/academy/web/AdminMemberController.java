package com.academy.web;

import com.academy.security.LoginMember;
import com.academy.service.AccountService;
import com.academy.service.MailService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 관리자 화면: 회원 관리 (목록·검색·임시 비밀번호 발급).
 *
 * 역할: /admin/members 회원 표와 "임시 비밀번호 발급" 버튼. 메일을 못 보내면 임시 비밀번호를 관리자 화면에 한 번만 보여 준다.
 * 누가 부르나: 브라우저(관리자) → SecurityConfig 가 /admin/** 는 ADMIN 만 통과시킴
 * 누구를 부르나: AccountService.members / issueTempPassword, MailService.isEnabled → templates/admin/members.html
 */
@Controller
@RequestMapping("/admin/members")
public class AdminMemberController {

    private final AccountService accountService;
    private final MailService mailService;

    public AdminMemberController(AccountService accountService, MailService mailService) {
        this.accountService = accountService;
        this.mailService = mailService;
    }

    @GetMapping
    public String list(@AuthenticationPrincipal LoginMember me,
                       @RequestParam(name = "q", required = false) String q, Model model) {
        model.addAttribute("members", accountService.members(me.getId(), q));
        model.addAttribute("q", q == null ? "" : q.trim());
        model.addAttribute("mailEnabled", mailService.isEnabled());
        return "admin/members";
    }

    @PostMapping("/{id}/temp-password")
    public String issueTempPassword(@AuthenticationPrincipal LoginMember me, @PathVariable("id") Long id,
                                    @RequestParam(name = "q", required = false) String q,
                                    RedirectAttributes redirect) {
        AccountService.TempPasswordResult r = accountService.issueTempPassword(me.getId(), id);
        if (r.mailed()) {
            redirect.addFlashAttribute("toast", r.nickname() + " 님 메일로 임시 비밀번호를 보냈어요.");
        } else {
            redirect.addFlashAttribute("tempResult", r);   // flash: 다음 화면에서 딱 한 번만 보임
        }
        if (q != null && !q.isBlank()) redirect.addAttribute("q", q.trim());
        return "redirect:/admin/members";
    }
}
