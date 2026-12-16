package com.academy.api;

import com.academy.dto.ApiResponses.DailyStatResponse;
import com.academy.dto.ApiResponses.MemberSummary;
import com.academy.security.LoginMember;
import com.academy.service.MemberService;
import com.academy.service.StatsQueryService;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * 회원 API
 *   GET /api/members/me                 내 정보
 *   GET /api/members/me/stats?days=14   내 하루 통계
 *   GET /api/members/{id}/avatar        프로필 사진 (없으면 404)
 *   GET /api/members/check-username?username=xx  아이디 중복 확인 (회원가입 화면에서 사용)
 *
 * 역할: 회원 REST API: 내 정보, 내 하루 통계, 프로필 사진, 아이디 중복 확인.
 * 누가 부르나: 브라우저의 common.js(가입 화면 아이디 확인), room.js(프로필 사진), 마이페이지
 * 누구를 부르나: MemberService, StatsQueryService
 */
@RestController
@RequestMapping("/api/members")
public class MemberApiController {

    private final MemberService memberService;
    private final StatsQueryService statsQueryService;

    public MemberApiController(MemberService memberService, StatsQueryService statsQueryService) {
        this.memberService = memberService;
        this.statsQueryService = statsQueryService;
    }

    @GetMapping("/me")
    public MemberSummary me(@AuthenticationPrincipal LoginMember me) {
        return MemberSummary.of(memberService.get(me.getId()));
    }

    @GetMapping("/me/stats")
    public List<DailyStatResponse> myStats(@RequestParam(name = "days", defaultValue = "14") int days,
                                           @AuthenticationPrincipal LoginMember me) {
        return statsQueryService.daily(me.getId(), Math.max(1, Math.min(days, 90)));
    }

    @GetMapping("/{id}/avatar")
    public ResponseEntity<Resource> avatar(@PathVariable("id") Long id) {
        Resource r = memberService.avatar(id);
        if (r == null) return ResponseEntity.notFound().build();
        MediaType type = MediaTypeFactory.getMediaType(r).orElse(MediaType.IMAGE_PNG);
        return ResponseEntity.ok().contentType(type).cacheControl(CacheControl.maxAge(1, TimeUnit.MINUTES)).body(r);
    }

    @GetMapping("/check-username")
    public Map<String, Boolean> checkUsername(@RequestParam("username") String username) {
        return Map.of("available", !memberService.isUsernameTaken(username));
    }
}
