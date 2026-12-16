package com.academy.web;

import com.academy.domain.CheerType;
import com.academy.domain.RoomTheme;
import com.academy.domain.RoomVisibility;
import com.academy.domain.TaskCategory;
import com.academy.dto.ApiResponses.MemberSummary;
import com.academy.service.MemberService;
import com.academy.domain.StudyRoom;
import com.academy.dto.RoomForm;
import com.academy.exception.ForbiddenException;
import com.academy.security.LoginMember;
import com.academy.service.FocusService;
import com.academy.service.RoomService;
import com.academy.service.StatsQueryService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 자습실 화면들. 주소는 자원(/rooms) 중심으로, HTTP 메서드로 동작을 구분한다.
 *   GET    /rooms            목록
 *   GET    /rooms/new        만들기 폼
 *   POST   /rooms            만들기
 *   GET    /rooms/{id}       입장(3D 방)
 *   GET    /rooms/{id}/edit  수정 폼
 *   PUT    /rooms/{id}       수정   (폼의 숨은 _method=put 으로 전송)
 *   DELETE /rooms/{id}       삭제   (폼의 숨은 _method=delete 로 전송)
 *
 * 역할: 자습실 화면들: 목록, 만들기/수정 폼, 입장(3D 방), 삭제, 내 휴게실로 이동.
 * 누가 부르나: 브라우저(목록은 누구나, 나머지는 회원)
 * 누구를 부르나: RoomService, FocusService, StatsQueryService(히트맵), MemberService → templates/rooms/*.html (+ room.js, room3d.js)
 */
@Controller
@RequestMapping("/rooms")
public class RoomPageController {

    private final RoomService roomService;
    private final FocusService focusService;
    private final StatsQueryService statsQueryService;
    private final MemberService memberService;

    public RoomPageController(RoomService roomService, FocusService focusService, StatsQueryService statsQueryService,
                              MemberService memberService) {
        this.memberService = memberService;
        this.roomService = roomService;
        this.focusService = focusService;
        this.statsQueryService = statsQueryService;
    }

    @ModelAttribute("themes")
    public RoomTheme[] themes() {
        // 대연회장·기숙사 휴게실 테마는 공용 방 전용이라 고를 수 없다
        return java.util.Arrays.stream(RoomTheme.values()).filter(RoomTheme::isSelectable).toArray(RoomTheme[]::new);
    }

    @ModelAttribute("visibilities")
    public RoomVisibility[] visibilities() { return RoomVisibility.values(); }

    @GetMapping
    public String list(@RequestParam(name = "q", required = false) String q,
                       @AuthenticationPrincipal LoginMember me, Model model) {
        model.addAttribute("rooms", roomService.list(me == null ? null : me.getId(), q));
        model.addAttribute("commonRoom", roomService.commonRoom());
        model.addAttribute("lounges", roomService.houseLounges());
        var myHouse = me == null ? null : memberService.get(me.getId()).getHouse();
        model.addAttribute("myHouse", myHouse == null ? null : myHouse.name());
        model.addAttribute("q", q);
        return "rooms/list";
    }

    @GetMapping("/new")
    public String createForm(Model model) {
        model.addAttribute("form", new RoomForm());
        model.addAttribute("editing", false);
        return "rooms/form";
    }

    @PostMapping
    public String create(@Valid @ModelAttribute("form") RoomForm form, BindingResult binding,
                         @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            model.addAttribute("editing", false);
            return "rooms/form";
        }
        StudyRoom room = roomService.create(me.getId(), form);
        redirect.addFlashAttribute("toast", "새 자습실에 등불을 밝혔어요!");
        return "redirect:/rooms/" + room.getId();
    }

    /** 상단 메뉴 "내 휴게실": 내 기숙사 휴게실로 보낸다 */
    @GetMapping("/lounge")
    public String myLounge(@AuthenticationPrincipal LoginMember me) {
        var house = memberService.get(me.getId()).getHouse();
        if (house == null) return "redirect:/welcome";      // 아직 기숙사 배정 전
        return "redirect:/rooms/" + roomService.loungeOf(house).getId();
    }

    @GetMapping("/{id}")
    public String detail(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me, Model model) {
        StudyRoom room = roomService.getAccessible(me.getId(), id);
        model.addAttribute("room", roomService.getResponse(id));
        model.addAttribute("isOwner", room.isOwnedBy(me.getId()));
        model.addAttribute("cheerTypes", CheerType.values());
        model.addAttribute("categories", TaskCategory.values());
        model.addAttribute("me", MemberSummary.of(memberService.get(me.getId())));
        model.addAttribute("running", focusService.running(me.getId()).orElse(null));
        model.addAttribute("heatmap", statsQueryService.roomHeatmapLevels(id, 14));
        model.addAttribute("busiestHour", statsQueryService.roomBusiestHour(id, 14));
        return "rooms/detail";
    }

    @GetMapping("/{id}/edit")
    public String editForm(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me, Model model) {
        StudyRoom room = roomService.get(id);
        if (!room.isOwnedBy(me.getId())) throw new ForbiddenException("방장만 수정할 수 있어요.");
        if (room.isCommon()) throw new ForbiddenException("공용 방(대연회장·휴게실)은 꾸밀 수 없어요.");
        model.addAttribute("form", RoomForm.from(room));
        model.addAttribute("roomId", id);
        model.addAttribute("editing", true);
        return "rooms/form";
    }

    @PutMapping("/{id}")
    public String update(@PathVariable("id") Long id, @Valid @ModelAttribute("form") RoomForm form, BindingResult binding,
                         @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            model.addAttribute("roomId", id);
            model.addAttribute("editing", true);
            return "rooms/form";
        }
        roomService.update(me.getId(), id, form);
        redirect.addFlashAttribute("toast", "자습실을 새로 꾸몄어요.");
        return "redirect:/rooms/" + id;
    }

    @DeleteMapping("/{id}")
    public String delete(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me, RedirectAttributes redirect) {
        roomService.delete(me.getId(), id);
        redirect.addFlashAttribute("toast", "자습실의 등불을 껐어요.");
        return "redirect:/rooms";
    }
}
