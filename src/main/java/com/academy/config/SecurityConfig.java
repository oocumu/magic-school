package com.academy.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

/**
 * 보안 설정: 회원/비회원이 볼 수 있는 페이지를 나눈다.
 *  - 비회원: 메인, 자습실 목록 구경, 통계, 로그인/회원가입
 *  - 회원  : 자습실 입장, 방 만들기, 하는 일/응원, 파일 업·다운로드, 마이페이지
 *  - 관리자: 통계 수동 재가공
 *
 * 역할: 주소별 접근 권한(비회원/회원/관리자), 로그인·로그아웃, /api 의 401 응답을 정한다.
 * 누가 부르나: 모든 HTTP 요청이 컨트롤러에 닿기 전에 이 필터 체인을 먼저 지난다
 * 누구를 부르나: LoginMemberService(아이디로 회원 찾기), PasswordConfig 의 BCrypt(비밀번호 비교)
 */
@Configuration
@ConditionalOnWebApplication   // 통계 배치(웹 없이 실행)에서는 보안 필터가 필요 없다
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/css/**", "/js/**", "/fonts/**", "/images/**", "/favicon.ico", "/error").permitAll()
                .requestMatchers("/", "/login", "/signup", "/stats").permitAll()
                .requestMatchers("/password/forgot", "/password/reset").permitAll()   // 비밀번호 찾기 (비회원)
                .requestMatchers(HttpMethod.GET, "/rooms", "/api/rooms", "/api/stats/rankings",
                                 "/api/members/*/avatar", "/api/members/check-username",
                                 "/timetables/*", "/api/timetables/*", "/invites/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/stats/aggregations").hasRole("ADMIN")
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .formLogin(form -> form
                .loginPage("/login")              // 우리가 만든 로그인 화면
                .loginProcessingUrl("/login")     // 폼이 POST 하는 주소 (Security 가 처리)
                .defaultSuccessUrl("/castle")
                .failureUrl("/login?error")
                .permitAll())
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessUrl("/?logout"))
            // REST API 는 로그인 화면으로 보내지 않고 401 상태 코드로 응답
            .exceptionHandling(ex -> ex.defaultAuthenticationEntryPointFor(
                new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED), PathPatternRequestMatcher.withDefaults().matcher("/api/**")));
        return http.build();
    }
}
