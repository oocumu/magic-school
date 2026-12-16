package com.academy.service;

import com.academy.domain.Member;
import com.academy.domain.PasswordResetToken;
import com.academy.exception.BusinessException;
import com.academy.repository.MemberRepository;
import com.academy.repository.PasswordResetTokenRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

/**
 * 스스로 비밀번호 재설정 (실제 서비스들이 쓰는 방식: 메일로 1회용 링크).
 *
 * 역할: "비밀번호를 잊으셨나요?" → 재설정 링크 메일 → 새 비밀번호 저장. 토큰은 해시만 저장, 30분·1회용, 1시간에 3번까지.
 * 누가 부르나: PasswordResetController(/password/forgot, /password/reset)
 * 누구를 부르나: MemberRepository, PasswordResetTokenRepository, PasswordEncoder, PasswordPolicy, MailService
 */
@Service
@Transactional(readOnly = true)
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);

    static final int EXPIRE_MINUTES = 30;
    static final int MAX_PER_HOUR = 3;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final MemberRepository memberRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final MailService mailService;
    private final String baseUrl;
    private final String siteName;
    private Clock clock = Clock.systemDefaultZone();

    public PasswordResetService(MemberRepository memberRepository, PasswordResetTokenRepository tokenRepository,
                                PasswordEncoder passwordEncoder, MailService mailService,
                                @Value("${academy.base-url:http://localhost:8080}") String baseUrl,
                                @Value("${academy.name:노크턴}") String siteName) {
        this.memberRepository = memberRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.mailService = mailService;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.siteName = siteName;
    }

    /** 테스트에서 시계를 바꿔 끼우기 위한 것 */
    void setClock(Clock clock) { this.clock = clock; }

    /**
     * 재설정 요청. 아이디나 이메일 어느 쪽이든 받는다.
     * 회원이 없어도, 메일이 없어도, 너무 자주 요청해도 **밖에서 보기엔 똑같이** 끝난다 (계정이 있는지 알려 주지 않기).
     */
    @Transactional
    public void request(String usernameOrEmail) {
        if (usernameOrEmail == null || usernameOrEmail.isBlank()) return;
        String key = usernameOrEmail.trim();
        Optional<Member> found = key.contains("@")
                ? memberRepository.findByEmailIgnoreCase(AccountService.normalizeEmail(key))
                : memberRepository.findByUsername(key);
        if (found.isEmpty() || found.get().getEmail() == null) return;
        Member m = found.get();
        LocalDateTime now = LocalDateTime.now(clock);
        if (tokenRepository.countByMemberAndCreatedAtAfter(m, now.minusHours(1)) >= MAX_PER_HOUR) {
            log.info("비밀번호 재설정 요청이 너무 잦아 건너뜀: member {}", m.getId());
            return;
        }
        if (!mailService.isEnabled()) {
            // 메일을 못 보내면 링크를 만들어도 쓸 데가 없다. 토큰은 절대 로그에 남기지 않는다.
            log.info("메일 설정이 없어 비밀번호 재설정 링크를 보내지 못했어요: member {}", m.getId());
            return;
        }
        String raw = newRawToken();
        tokenRepository.save(new PasswordResetToken(m, sha256(raw), now, now.plusMinutes(EXPIRE_MINUTES)));
        mailService.send(m.getEmail(), "[" + siteName + "] 비밀번호 재설정 링크",
                m.getNickname() + " 님, 비밀번호 재설정을 요청하셨어요.\n\n"
                        + "아래 링크에서 " + EXPIRE_MINUTES + "분 안에 새 비밀번호를 정해 주세요. (한 번만 쓸 수 있어요)\n"
                        + baseUrl + "/password/reset?token=" + raw + "\n\n"
                        + "직접 요청하지 않았다면 이 메일은 무시해도 괜찮아요. 비밀번호는 바뀌지 않아요.");
        log.info("비밀번호 재설정 링크 발급: member {}", m.getId());
    }

    /** 링크가 아직 쓸 수 있는지 (재설정 화면을 그릴 때) */
    public boolean isValid(String rawToken) {
        return find(rawToken).filter(t -> t.isUsable(LocalDateTime.now(clock))).isPresent();
    }

    /** 새 비밀번호 저장 → 이 링크 사용 처리 + 같은 회원의 다른 링크도 모두 무효 */
    @Transactional
    public Member reset(String rawToken, String next, String confirm) {
        LocalDateTime now = LocalDateTime.now(clock);
        PasswordResetToken token = find(rawToken)
                .filter(t -> t.isUsable(now))
                .orElseThrow(() -> new BusinessException("링크가 만료됐거나 이미 사용됐어요. 다시 요청해 주세요."));
        PasswordPolicy.check(next, confirm);
        Member m = token.getMember();
        m.changePassword(passwordEncoder.encode(next));
        token.markUsed(now);
        tokenRepository.findByMemberAndUsedAtIsNull(m).forEach(t -> t.markUsed(now));
        log.info("비밀번호 재설정 완료: {}", m.getUsername());
        return m;
    }

    private Optional<PasswordResetToken> find(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 100) return Optional.empty();
        return tokenRepository.findByTokenHash(sha256(rawToken.trim()));
    }

    /** 32바이트 무작위 → URL 에 넣기 좋은 Base64 (43글자) */
    static String newRawToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256(String raw) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(d);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
