package com.academy.web;

import com.academy.domain.Badge;
import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.domain.AvatarLook;
import com.academy.domain.TaskCategory;
import com.academy.dto.AvatarForm;
import com.academy.dto.ProfileForm;
import com.academy.service.TimetableService;
import com.academy.exception.BusinessException;
import com.academy.security.LoginMember;
import com.academy.service.FocusService;
import com.academy.service.MemberService;
import com.academy.service.RoomService;
import com.academy.service.StatsQueryService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

/**
 * 마이페이지: 내 통계, 칭호, 프로필 수정, 프로필 사진 업로드
 *
 * 역할: 마이페이지(/me): 내 통계·칭호·하루 표·물약 카드, 프로필 수정, 캐릭터 꾸미기, 프로필 사진.
 * 누가 부르나: 브라우저(회원)
 * 누구를 부르나: MemberService, StatsQueryService, FocusService, TimetableService, RoomService, AlchemyService → templates/me/*.html
 */
@Controller
@RequestMapping("/me")
public class MyPageController {

    private final MemberService memberService;
    private final StatsQueryService statsQueryService;
    private final FocusService focusService;
    private final TimetableService timetableService;
    private final RoomService roomService;
    private final com.academy.service.AlchemyService alchemyService;

    public MyPageController(MemberService memberService, StatsQueryService statsQueryService, FocusService focusService,
                            TimetableService timetableService, RoomService roomService,
                            com.academy.service.AlchemyService alchemyService) {
        this.alchemyService = alchemyService;
        this.timetableService = timetableService;
        this.roomService = roomService;
        this.memberService = memberService;
        this.statsQueryService = statsQueryService;
        this.focusService = focusService;
    }

    @ModelAttribute("houses")
    public House[] houses() { return House.values(); }

    @GetMapping
    public String myPage(@AuthenticationPrincipal LoginMember me, Model model) {
        model.addAttribute("member", memberService.get(me.getId()));
        model.addAttribute("summary", statsQueryService.summary(me.getId()));
        var daily = statsQueryService.daily(me.getId(), 14);
        model.addAttribute("daily", daily);
        model.addAttribute("dailyMax", daily.stream().mapToLong(d -> d.focusSeconds()).max().orElse(0));
        model.addAttribute("badges", Badge.values());
        model.addAttribute("earned", statsQueryService.badges(me.getId()));
        model.addAttribute("recent", focusService.recent(me.getId()));
        model.addAttribute("timetable", timetableService.build(me.getId(), java.time.LocalDate.now()));
        model.addAttribute("categories", TaskCategory.values());
        model.addAttribute("shared", timetableService.mine(me.getId()));
        var alchemy = alchemyService.me(me.getId());                     // 물약 공방 카드
        model.addAttribute("alchemy", alchemy);
        model.addAttribute("alchemyItemCount", alchemy.items().stream().mapToInt(i -> i.qty()).sum());
        // 대시보드 "내 자습실" 카드: 내가 방장인 방만
        model.addAttribute("myRooms", roomService.list(me.getId(), null).stream()
                .filter(r -> r.owner() != null && me.getId().equals(r.owner().id())).limit(5).toList());
        return "me/mypage";
    }

    @GetMapping("/edit")
    public String editForm(@AuthenticationPrincipal LoginMember me, Model model) {
        Member m = memberService.get(me.getId());
        model.addAttribute("form", ProfileForm.from(m));
        model.addAttribute("member", m);
        return "me/edit";
    }

    @PutMapping
    public String update(@Valid @ModelAttribute("form") ProfileForm form, BindingResult binding,
                         @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            model.addAttribute("member", memberService.get(me.getId()));
            return "me/edit";
        }
        memberService.updateProfile(me.getId(), form);
        me.setNickname(form.getNickname());   // 화면 상단 닉네임도 바로 바뀌게
        redirect.addFlashAttribute("toast", "프로필을 고쳤어요.");
        return "redirect:/me";
    }

    /** 캐릭터 꾸미기 화면 */
    @GetMapping("/avatar")
    public String avatarForm(@AuthenticationPrincipal LoginMember me, Model model) {
        Member m = memberService.get(me.getId());
        model.addAttribute("form", AvatarForm.from(m));
        addAvatarOptions(model, m);
        return "me/avatar";
    }

    /** 캐릭터 저장: PUT /me/avatar (폼의 숨은 _method=put) */
    @PutMapping("/avatar")
    public String saveAvatar(@Valid @ModelAttribute("form") AvatarForm form, BindingResult binding,
                             @AuthenticationPrincipal LoginMember me, Model model, RedirectAttributes redirect) {
        if (binding.hasErrors()) {
            addAvatarOptions(model, memberService.get(me.getId()));
            return "me/avatar";
        }
        memberService.changeLook(me.getId(), form);
        redirect.addFlashAttribute("toast", "새 모습으로 변신했어요!");
        return "redirect:/me";
    }

    private void addAvatarOptions(Model model, Member m) {
        model.addAttribute("member", m);
        model.addAttribute("hats", AvatarLook.HATS);
        model.addAttribute("hairs", AvatarLook.HAIRS);
        model.addAttribute("eyesList", AvatarLook.EYES);
        model.addAttribute("accessories", AvatarLook.ACCESSORIES);
    }

    /** 프로필 사진 업로드 (multipart/form-data) */
    @PostMapping("/avatar")
    public String uploadAvatar(@RequestParam("image") MultipartFile image, @AuthenticationPrincipal LoginMember me,
                               RedirectAttributes redirect) {
        try {
            memberService.changeAvatar(me.getId(), image);
            redirect.addFlashAttribute("toast", "새 초상화를 걸었어요!");
        } catch (BusinessException e) {
            redirect.addFlashAttribute("toastError", e.getMessage());
        }
        return "redirect:/me/edit";
    }
}
