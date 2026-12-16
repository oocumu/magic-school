package com.academy.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 계정 관련 인터셉터 등록 (임시 비밀번호 → 강제 변경).
 *
 * 역할: PasswordChangeInterceptor 를 모든 주소에 걸고, 정적 파일·비밀번호 변경 화면·에러 화면은 빼 준다.
 * 누가 부르나: 스프링 MVC 가 시작할 때 (WebMvcConfigurer)
 * 누구를 부르나: PasswordChangeInterceptor
 */
@Configuration
public class AccountWebConfig implements WebMvcConfigurer {

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new PasswordChangeInterceptor())
                .addPathPatterns("/**")
                .excludePathPatterns(PasswordChangeInterceptor.CHANGE_URL, "/logout", "/login", "/error", "/error/**",
                        "/css/**", "/js/**", "/fonts/**", "/images/**", "/favicon.ico", "/favicon.ico.svg",
                        "/password/**", "/api/members/*/avatar");
    }
}
