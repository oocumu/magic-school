package com.academy.web;

import com.academy.service.MemberService;
import com.academy.security.LoginMember;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ModelAttribute;

/**
 * 모든 화면 위쪽 머리줄(header)에 필요한 값을 넣어 준다.
 * - 기숙사(navHouse): <html data-house> 로 기숙사 강조색을 고른다.
 * 프로필 사진이 있는 사람만 사진을 요청하게 해서, 없는 사람은 404 요청이 생기지 않게 한다.
 *
 * 역할: 모든 화면 머리줄에 필요한 값(navHasAvatar, navHouse)을 Model 에 자동으로 넣어 준다.
 * 누가 부르나: 스프링 MVC 가 web/* 컨트롤러가 실행될 때마다 자동 호출
 * 누구를 부르나: MemberService.find → fragments/layout.html 이 사용
 */
@ControllerAdvice(basePackages = "com.academy.web")
public class NavModelAdvice {

    private final MemberService memberService;

    public NavModelAdvice(MemberService memberService) {
        this.memberService = memberService;
    }

    @ModelAttribute("navHasAvatar")
    public boolean navHasAvatar(@AuthenticationPrincipal LoginMember login) {
        if (login == null) return false;
        return memberService.find(login.getId())
                .map(m -> m.getAvatarFileName() != null)
                .orElse(false);
    }

    /** 로그인한 사람의 기숙사 (STAR/MOON/DAWN/FOREST). 화면 강조색을 기숙사 색으로 바꾸는 데 쓴다. */
    @ModelAttribute("navHouse")
    public String navHouse(@AuthenticationPrincipal LoginMember login) {
        if (login == null) return null;
        return memberService.find(login.getId())
                .map(m -> m.getHouse() == null ? null : m.getHouse().name())   // 배정 전이면 기본 색
                .orElse(null);
    }
}
