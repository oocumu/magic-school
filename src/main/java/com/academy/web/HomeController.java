package com.academy.web;

import com.academy.service.RoomService;
import com.academy.service.StatsQueryService;
import com.academy.security.LoginMember;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * 메인 화면
 *
 * 역할: 메인(학교 안내) 화면 / 을 그린다.
 * 누가 부르나: 브라우저(누구나)
 * 누구를 부르나: RoomService(방 4개·대연회장), StatsQueryService.weeklyRanking → templates/index.html
 */
@Controller
public class HomeController {

    private final RoomService roomService;
    private final StatsQueryService statsQueryService;

    public HomeController(RoomService roomService, StatsQueryService statsQueryService) {
        this.roomService = roomService;
        this.statsQueryService = statsQueryService;
    }

    @GetMapping("/")
    public String home(@AuthenticationPrincipal LoginMember me, Model model) {
        model.addAttribute("rooms", roomService.list(me == null ? null : me.getId(), null).stream().limit(4).toList());
        model.addAttribute("commonRoom", roomService.commonRoom());
        model.addAttribute("ranking", statsQueryService.weeklyRanking(5));
        return "index";      // → templates/index.html
    }
}
