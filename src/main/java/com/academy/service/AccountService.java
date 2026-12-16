package com.academy.service;

import com.academy.domain.Member;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.MemberRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

/**
 * 계정 관리: 이메일 바꾸기, 비밀번호 바꾸기, (관리자) 회원 목록·임시 비밀번호 발급.
 *
 * 역할: 내 정보 관리(이메일·비밀번호)와 관리자의 임시 비밀번호 발급. 비밀번호는 언제나 BCrypt 로만 저장.
 * 누가 부르나: AccountController(/me/account, /me/password), AdminMemberController(/admin/members)
 * 누구를 부르나: MemberRepository, PasswordEncoder, PasswordPolicy, MailService
 */
@Service
@Transactional(readOnly = true)
public class AccountService {

    private static final Logger log = LoggerFactory.getLogger(AccountService.class);

    private final MemberRepository memberRepository;
    private final PasswordEncoder passwordEncoder;
    private final MailService mailService;
    private final String siteName;

    public AccountService(MemberRepository memberRepository, PasswordEncoder passwordEncoder, MailService mailService,
                          @Value("${academy.name:노크턴}") String siteName) {
        this.memberRepository = memberRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailService = mailService;
        this.siteName = siteName;
    }

    /** 관리자 화면에 돌려줄 결과. tempPassword 는 메일을 못 보냈을 때만 화면에 한 번 보여 준다. */
    public record TempPasswordResult(String username, String nickname, String email, String tempPassword, boolean mailed) { }

    /** 공백 제거 + 소문자. 빈 값은 null */
    public static String normalizeEmail(String email) {
        if (email == null || email.isBlank()) return null;
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public Member get(Long id) {
        return memberRepository.findById(id).orElseThrow(() -> new NotFoundException("회원을 찾을 수 없어요."));
    }

    /** 다른 회원이 이미 쓰는 메일인가? (내 것은 괜찮음) */
    public boolean isEmailUsedByOther(Long memberId, String email) {
        String e = normalizeEmail(email);
        return e != null && memberRepository.findByEmailIgnoreCase(e)
                .filter(m -> !m.getId().equals(memberId)).isPresent();
    }

    @Transactional
    public void changeEmail(Long memberId, String email) {
        String e = normalizeEmail(email);
        if (e == null) throw new BusinessException("이메일을 적어 주세요.");
        if (isEmailUsedByOther(memberId, e)) throw new BusinessException(409, "이미 다른 마법사가 쓰는 이메일이에요.");
        get(memberId).changeEmail(e);
        log.info("이메일 변경: member {}", memberId);
    }

    /** 본인 비밀번호 변경: 지금 비밀번호 확인 → 규칙 검사 → BCrypt 저장, 강제 변경 표시 해제 */
    @Transactional
    public void changePassword(Long memberId, String current, String next, String confirm) {
        Member m = get(memberId);
        if (current == null || !passwordEncoder.matches(current, m.getPassword())) {
            throw new BusinessException("지금 비밀번호가 맞지 않아요.");
        }
        PasswordPolicy.check(next, confirm);
        if (passwordEncoder.matches(next, m.getPassword())) {
            throw new BusinessException("지금과 다른 비밀번호로 정해 주세요.");
        }
        m.changePassword(passwordEncoder.encode(next));
        log.info("비밀번호 변경: {}", m.getUsername());
    }

    /** 관리자 회원 목록 (아이디·닉네임·이메일로 검색) */
    public List<Member> members(Long adminId, String query) {
        requireAdmin(adminId);
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return memberRepository.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
                .filter(m -> q.isEmpty()
                        || m.getUsername().toLowerCase(Locale.ROOT).contains(q)
                        || m.getNickname().toLowerCase(Locale.ROOT).contains(q)
                        || (m.getEmail() != null && m.getEmail().contains(q)))
                .toList();
    }

    /**
     * 임시 비밀번호 발급: 무작위 10글자 → BCrypt 로 저장 → 다음 로그인 때 바꾸게 표시 → 메일로 보내기.
     * 메일을 못 보내면 결과에 원문을 담아 관리자 화면에 한 번만 보여 준다. (로그에는 절대 남기지 않음)
     */
    @Transactional
    public TempPasswordResult issueTempPassword(Long adminId, Long targetId) {
        Member admin = requireAdmin(adminId);
        Member target = get(targetId);
        String temp = PasswordPolicy.temporary();
        target.resetToTemporaryPassword(passwordEncoder.encode(temp));

        boolean mailed = target.getEmail() != null && mailService.send(target.getEmail(),
                "[" + siteName + "] 임시 비밀번호 안내",
                target.getNickname() + " 님, 관리자가 임시 비밀번호를 만들었어요.\n\n"
                        + "아이디: " + target.getUsername() + "\n"
                        + "임시 비밀번호: " + temp + "\n\n"
                        + "로그인하면 바로 새 비밀번호로 바꾸는 화면이 나와요.\n"
                        + "직접 요청하지 않았다면 관리자에게 알려 주세요.");
        log.info("임시 비밀번호 발급: 관리자 {} → 회원 {} (전달: {})", admin.getUsername(), target.getUsername(),
                mailed ? "메일" : "관리자 화면");
        return new TempPasswordResult(target.getUsername(), target.getNickname(), target.getEmail(),
                mailed ? null : temp, mailed);
    }

    private Member requireAdmin(Long adminId) {
        Member admin = get(adminId);
        if (!admin.isAdmin()) throw new ForbiddenException("관리자만 할 수 있어요.");
        return admin;
    }
}
