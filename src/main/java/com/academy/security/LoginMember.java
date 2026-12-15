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
 */
public class LoginMember implements UserDetails {

    private final Long id;
    private final String username;
    private final String password;
    private String nickname;
    private final String role;

    public LoginMember(Member m) {
        this.id = m.getId();
        this.username = m.getUsername();
        this.password = m.getPassword();
        this.nickname = m.getNickname();
        this.role = m.getRole().name();
    }

    public Long getId() { return id; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public boolean isAdmin() { return "ADMIN".equals(role); }

    @Override public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role));
    }
    @Override public String getPassword() { return password; }
    @Override public String getUsername() { return username; }
}
