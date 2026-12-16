package com.academy.web;

import com.academy.security.LoginMember;
import com.academy.service.CastleService;
import com.academy.service.MemberService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/**
 * 노크턴 성 탐험 화면: 복도를 걸어 다니다가 문 앞에서 방에 들어간다
 */
@Controller
public class CastlePageController {

    private final MemberService memberService;
    private final CastleService castleService;

    public CastlePageController(MemberService memberService, CastleService castleService) {
        this.memberService = memberService;
        this.castleService = castleService;
    }

    /** from = 방에서 나왔을 때 그 방 문 앞에서 시작하려고 받는 방 번호 */
    @GetMapping("/castle")
    public String castle(@AuthenticationPrincipal LoginMember me,
                         @RequestParam(name = "from", required = false) Long from, Model model) {
        var member = memberService.get(me.getId());
        model.addAttribute("member", member);
        model.addAttribute("me", com.academy.dto.ApiResponses.MemberSummary.of(member));
        model.addAttribute("from", from);
        model.addAttribute("houseColors", castleService.houseColors());
        return "castle";      // → templates/castle.html
    }
}
