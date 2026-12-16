package com.academy.config;

import com.academy.security.LoginMember;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;

/**
 * 임시 비밀번호로 로그인한 사람은 비밀번호를 바꾸기 전까지 다른 화면을 못 쓰게 막는다.
 *
 * 역할: 로그인 정보(LoginMember)의 mustChangePassword 가 true 면 화면 요청은 /me/password 로 보내고, API 는 403 JSON.
 * 누가 부르나: 스프링 MVC (AccountWebConfig 가 등록, 컨트롤러 실행 직전마다)
 * 누구를 부르나: SecurityContextHolder (지금 로그인한 사람)
 */
public class PasswordChangeInterceptor implements HandlerInterceptor {

    static final String CHANGE_URL = "/me/password";
    static final String MESSAGE = "임시 비밀번호로 로그인했어요. 새 비밀번호로 바꿔 주세요.";

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof LoginMember me) || !me.isMustChangePassword()) {
            return true;
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (path.startsWith("/api/")) {
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType("application/json");
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            // ErrorResponse 와 같은 모양 (common.js 가 message 를 토스트로 보여 줌)
            response.getWriter().write("{\"status\":403,\"error\":\"PASSWORD_CHANGE_REQUIRED\",\"message\":\""
                    + MESSAGE + "\",\"fieldErrors\":{},\"timestamp\":\"" + LocalDateTime.now() + "\"}");
            return false;
        }
        response.sendRedirect(request.getContextPath() + CHANGE_URL);
        return false;
    }
}
