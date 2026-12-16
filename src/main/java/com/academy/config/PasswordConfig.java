package com.academy.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * 비밀번호 암호화 방식: BCrypt (같은 비밀번호도 매번 다른 값으로 저장된다)
 *
 * 역할: 비밀번호 암호화기(BCryptPasswordEncoder)를 빈으로 등록한다.
 * 누가 부르나: 스프링이 시작할 때 / 주입받아 쓰는 곳: MemberService, CommonRoomInitializer, DemoDataInitializer, Spring Security 로그인
 * 누구를 부르나: BCryptPasswordEncoder
 */
@Configuration
public class PasswordConfig {
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
