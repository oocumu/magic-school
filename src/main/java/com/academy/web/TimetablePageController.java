package com.academy.web;

import com.academy.domain.TaskCategory;
import com.academy.security.LoginMember;
import com.academy.service.TimetableService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * 공유된 하루 표 화면
 *   GET /timetables          친구들이 공유한 표 게시판 (회원)
 *   GET /timetables/{code}   공유 링크 (누구나 볼 수 있음)
 *
 * 역할: 공유된 하루 표 게시판(/timetables)과 공유 링크 화면(/timetables/{code}).
 * 누가 부르나: 브라우저(게시판은 회원, 링크는 누구나)
 * 누구를 부르나: TimetableService → templates/timetables/*.html (+ timetable.js)
 */
@Controller
public class TimetablePageController {

    private final TimetableService timetableService;

    public TimetablePageController(TimetableService timetableService) { this.timetableService = timetableService; }

    @GetMapping("/timetables")
    public String list(Model model) {
        model.addAttribute("items", timetableService.feed(30));
        model.addAttribute("categories", TaskCategory.values());
        return "timetables/list";
    }

    @GetMapping("/timetables/{code}")
    public String detail(@PathVariable("code") String code, @AuthenticationPrincipal LoginMember me, Model model) {
        model.addAttribute("item", timetableService.getResponse(code));
        model.addAttribute("categories", TaskCategory.values());
        model.addAttribute("isMine", timetableService.isOwner(me == null ? null : me.getId(), code));
        return "timetables/detail";
    }
}
