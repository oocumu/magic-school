package com.academy.config;

import com.academy.domain.OnboardingStep;
import com.academy.exception.ErrorResponse;
import com.academy.security.LoginMember;
import com.academy.service.MemberService;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * 입학 문지기: 입학 준비(캐릭터 → 기숙사 배정 → 지팡이)를 끝내지 않은 새 입학생이
 * 성·자습실·마이페이지 같은 화면에 가려고 하면 지금 단계 화면으로 돌려보낸다.
 * REST API(/api/**) 는 화면 이동 대신 403 JSON 으로 알려 준다.
 *
 * 역할: HandlerInterceptor. 로그인한 회원의 onboardingStep 을 보고 통과/되돌려 보내기를 정한다.
 *       다 끝난 회원은 세션에 표시해 두어서 다음 요청부터는 DB 를 다시 보지 않는다(폴링이 많아도 가벼움).
 * 누가 부르나: 스프링 MVC (WebConfig.addInterceptors 에서 등록, 정적 파일·로그인·/welcome/**·/api/onboarding/** 은 제외)
 * 누구를 부르나: MemberService.find, OnboardingStep.getPath, ErrorResponse(JSON)
 */
@Component
public class OnboardingInterceptor implements HandlerInterceptor {

    /** 세션에 "이 회원은 입학 준비를 다 했어요"를 적어 두는 이름 (값 = 회원 id) */
    static final String DONE_KEY = "academy.onboarded";

    /** 문지기가 아예 보지 않는 주소 (WebConfig 에서도 같은 목록으로 제외) */
    public static final List<String> EXCLUDED = List.of(
            "/css/**", "/js/**", "/fonts/**", "/images/**", "/favicon*", "/error", "/error/**",
            "/", "/login", "/logout", "/signup", "/welcome", "/welcome/**", "/api/onboarding/**",
            "/api/members/check-username", "/password", "/password/**");

    private final MemberService memberService;
    private final ObjectMapper objectMapper;

    public OnboardingInterceptor(MemberService memberService, ObjectMapper objectMapper) {
        this.memberService = memberService;
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof LoginMember me)) return true;   // 비회원은 SecurityConfig 가 담당

        HttpSession session = request.getSession(false);
        if (session != null && me.getId().equals(session.getAttribute(DONE_KEY))) return true;

        OnboardingStep step = memberService.find(me.getId()).map(m -> m.currentOnboardingStep()).orElse(null);
        if (step == null) {
            request.getSession().setAttribute(DONE_KEY, me.getId());
            return true;
        }
        String uri = request.getRequestURI().substring(request.getContextPath().length());
        if (uri.startsWith("/api/")) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            objectMapper.writeValue(response.getWriter(), ErrorResponse.of(403, "Onboarding Required",
                    "입학 준비를 먼저 마쳐 주세요. (" + step.getPath() + ")"));
            return false;
        }
        response.sendRedirect(request.getContextPath() + step.getPath());
        return false;
    }
}
