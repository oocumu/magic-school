package com.academy.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 계정 관련 인터셉터 등록 (임시 비밀번호 → 강제 변경).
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
