package com.academy.security;

import com.academy.repository.MemberRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/**
 * Spring Security 가 로그인할 때 DB 에서 회원을 찾는 데 쓰는 서비스
 *
 * 역할: 로그인할 때 아이디로 DB 에서 회원을 찾아 LoginMember 로 바꿔 준다.
 * 누가 부르나: Spring Security (POST /login 처리 중 자동 호출)
 * 누구를 부르나: MemberRepository.findByUsername()
 */
@Service
public class LoginMemberService implements UserDetailsService {

    private final MemberRepository memberRepository;

    public LoginMemberService(MemberRepository memberRepository) {
        this.memberRepository = memberRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        return memberRepository.findByUsername(username)
                .map(LoginMember::new)
                .orElseThrow(() -> new UsernameNotFoundException("없는 아이디: " + username));
    }
}
