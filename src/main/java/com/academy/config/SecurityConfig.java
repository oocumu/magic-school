package com.academy.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.rememberme.RememberMeAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

/**
 * 보안 설정: 회원/비회원이 볼 수 있는 페이지를 나눈다.
 *  - 비회원: 메인, 자습실 목록 구경, 통계, 로그인/회원가입
 *  - 회원  : 자습실 입장, 방 만들기, 하는 일/응원, 파일 업·다운로드, 마이페이지
 *  - 관리자: 통계 수동 재가공
 */
@Configuration
@ConditionalOnWebApplication    // 통계 배치(웹 없이 실행)에서는 보안 필터가 필요 없다
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/css/**", "/js/**", "/fonts/**", "/images/**", "/favicon.ico", "/error").permitAll()
                .requestMatchers("/", "/login", "/signup", "/stats").permitAll()
                .requestMatchers("/password/forgot", "/password/reset").permitAll()    // 비밀번호 찾기 (비회원)
                .requestMatchers(HttpMethod.GET, "/rooms", "/api/rooms", "/api/stats/rankings",
                                 "/api/members/*/avatar", "/api/members/check-username", "/api/version",
                                 "/timetables/*", "/api/timetables/*", "/invites/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/stats/aggregations").hasRole("ADMIN")
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .formLogin(form -> form
                .loginPage("/login")               // 우리가 만든 로그인 화면
                .loginProcessingUrl("/login")      // 폼이 POST 하는 주소 (Security 가 처리)
                .defaultSuccessUrl("/castle")
                .failureUrl("/login?error")
                .permitAll())
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessUrl("/?logout"))
            // 서버를 다시 배포해도 로그인이 풀리지 않게: 로그인 쿠키(14일)로 자동 재로그인
            .rememberMe(remember -> remember
                .key(rememberKey())
                .alwaysRemember(true)
                .tokenValiditySeconds(14 * 24 * 60 * 60))
            // CSRF 토큰은 세션 대신 쿠키(XSRF-TOKEN)에 둔다. JS 는 요청마다 쿠키에서 최신 값을 읽어서
            // 재배포 뒤에도 열려 있던 화면의 버튼이 그대로 동작한다
            .csrf(csrf -> csrf
                .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
            // 자동 재로그인 때 토큰이 바뀌면 새 값을 바로 쿠키로 내려보낸다
            .addFilterAfter(new CsrfCookieFilter(), RememberMeAuthenticationFilter.class)
            // REST API 는 로그인 화면으로 보내지 않고 401 상태 코드로 응답
            .exceptionHandling(ex -> ex.defaultAuthenticationEntryPointFor(
                new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED), PathPatternRequestMatcher.withDefaults().matcher("/api/**")));
        return http.build();
    }

    /** CSRF 토큰을 꺼내 보기만 해도 쿠키 저장소가 Set-Cookie 로 최신 값을 보낸다 */
    private static final class CsrfCookieFilter extends OncePerRequestFilter {
        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            CsrfToken token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
            if (token != null) token.getToken();
            chain.doFilter(request, response);
        }
    }

    /** 로그인 쿠키 서명 키. 운영에서는 REMEMBER_ME_KEY 환경변수로 바꿔 두기 */
    private static String rememberKey() {
        String key = System.getenv("REMEMBER_ME_KEY");
        return (key == null || key.isBlank()) ? "nocturne-remember-me" : key;
    }
}
