package com.academy.web;

import com.academy.security.LoginMember;
import com.academy.service.InviteService;
import com.academy.service.RoomService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 초대장 화면
 *   GET  /invites/{code}          초대장 보기 (누구나)
 *   GET  /invites/{code}/login    비회원용: 로그인시킨 뒤 다시 초대장으로 돌아오게 하는 주소
 *   POST /invites/{code}/accept   초대 받기 → 방 출입 권한 부여 후 입장
 *
 * 역할: 초대장 화면 보기(/invites/{code})와 초대 받기(POST accept → 방으로 이동).
 * 누가 부르나: 브라우저(초대 링크를 받은 사람)
 * 누구를 부르나: InviteService, RoomService → templates/invites/detail.html
 */
@Controller
public class InvitePageController {

    private final InviteService inviteService;
    private final RoomService roomService;

    public InvitePageController(InviteService inviteService, RoomService roomService) {
        this.inviteService = inviteService;
        this.roomService = roomService;
    }

    @GetMapping("/invites/{code}")
    public String detail(@PathVariable("code") String code, Model model) {
        InviteService.InviteView view = inviteService.view(code);
        model.addAttribute("invite", view.invite());
        model.addAttribute("room", roomService.getResponse(view.roomId()));
        model.addAttribute("usable", view.usable());
        return "invites/detail";
    }

    /** 로그인이 필요한 주소라 비회원은 로그인 화면으로 갔다가, 로그인 후 여기로 돌아와 초대장으로 이동 */
    @GetMapping("/invites/{code}/login")
    public String loginThenBack(@PathVariable("code") String code) {
        return "redirect:/invites/" + code;
    }

    @PostMapping("/invites/{code}/accept")
    public String accept(@PathVariable("code") String code, @AuthenticationPrincipal LoginMember me,
                         RedirectAttributes redirect) {
        Long roomId = inviteService.accept(me.getId(), code);
        redirect.addFlashAttribute("toast", "초대장을 받았어요. 어서 와요!");
        return "redirect:/rooms/" + roomId;
    }
}
