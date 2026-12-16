package com.academy.security;

import com.academy.domain.Member;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/**
 * 로그인한 사용자 정보(세션에 보관).
 * 컨트롤러에서 @AuthenticationPrincipal LoginMember me 로 꺼내 쓴다.
 *
 * 역할: 로그인한 사람 정보(id, 아이디, 닉네임, 권한)를 세션에 담아 두는 객체(UserDetails).
 * 누가 부르나: 컨트롤러들이 @AuthenticationPrincipal LoginMember me 로 꺼내 씀
 * 누구를 부르나: 만들 때 Member 엔티티의 값을 복사한다 (LoginMemberService 가 생성)
 */
public class LoginMember implements UserDetails {

    private final Long id;
    private final String username;
    private final String password;
    private String nickname;
    private final String role;
    private boolean mustChangePassword;   // 임시 비밀번호로 로그인했으면 true (PasswordChangeInterceptor 가 봄)

    public LoginMember(Member m) {
        this.id = m.getId();
        this.username = m.getUsername();
        this.password = m.getPassword();
        this.nickname = m.getNickname();
        this.role = m.getRole().name();
        this.mustChangePassword = m.isMustChangePassword();
    }

    public Long getId() { return id; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public boolean isMustChangePassword() { return mustChangePassword; }
    public void setMustChangePassword(boolean mustChangePassword) { this.mustChangePassword = mustChangePassword; }
    public boolean isAdmin() { return "ADMIN".equals(role); }

    @Override public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role));
    }
    @Override public String getPassword() { return password; }
    @Override public String getUsername() { return username; }
}
