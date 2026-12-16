package com.academy.service;

import com.academy.domain.Member;
import com.academy.domain.SignupCode;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.MemberRepository;
import com.academy.repository.SignupCodeRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

/**
 * 입학 추천 코드 발급·확인·사용 처리 (관리자만 발급할 수 있다).
 *
 * 역할: 입학 추천 코드 발급(관리자)·확인·사용 처리·사용 중지.
 * 누가 부르나: AdminPageController(/admin/codes), AuthController(isUsable), MemberService.signup(consume)
 * 누구를 부르나: SignupCodeRepository, MemberRepository(관리자 확인), CodeGenerator
 */
@Service
@Transactional(readOnly = true)
public class SignupCodeService {

    private static final Logger log = LoggerFactory.getLogger(SignupCodeService.class);

    private final SignupCodeRepository codeRepository;
    private final MemberRepository memberRepository;

    public SignupCodeService(SignupCodeRepository codeRepository, MemberRepository memberRepository) {
        this.codeRepository = codeRepository;
        this.memberRepository = memberRepository;
    }

    public List<SignupCode> list() {
        return codeRepository.findAllByOrderByCreatedAtDesc();
    }

    /** 관리자가 새 코드를 만든다. days 가 0 이면 기한 없음. */
    @Transactional
    public SignupCode issue(Long adminId, String memo, int maxUses, int days) {
        Member admin = memberRepository.findById(adminId).orElseThrow(() -> new NotFoundException("회원을 찾을 수 없어요."));
        if (!admin.isAdmin()) throw new ForbiddenException("관리자만 추천 코드를 만들 수 있어요.");
        if (maxUses < 1 || maxUses > 100) throw new BusinessException(400, "사용 가능 횟수는 1~100 사이로 정해 주세요.");
        if (days < 0 || days > 365) throw new BusinessException(400, "유효 기간은 0~365일 사이로 정해 주세요.");
        String code;
        do {
            code = "NOC-" + CodeGenerator.next(6).toUpperCase(Locale.ROOT);
        } while (codeRepository.existsByCode(code));
        LocalDateTime expires = days == 0 ? null : LocalDateTime.now().plusDays(days);
        String cleanMemo = memo == null ? null : memo.strip();
        if (cleanMemo != null && cleanMemo.length() > 40) cleanMemo = cleanMemo.substring(0, 40);
        SignupCode saved = codeRepository.save(new SignupCode(code, cleanMemo, admin, maxUses, expires));
        log.info("추천 코드 발급: {} ({}회, {}일) by {}", code, maxUses, days, admin.getUsername());
        return saved;
    }

    @Transactional
    public void revoke(Long adminId, Long codeId) {
        Member admin = memberRepository.findById(adminId).orElseThrow(() -> new NotFoundException("회원을 찾을 수 없어요."));
        if (!admin.isAdmin()) throw new ForbiddenException("관리자만 추천 코드를 막을 수 있어요.");
        SignupCode code = codeRepository.findById(codeId).orElseThrow(() -> new NotFoundException("추천 코드를 찾을 수 없어요."));
        code.revoke();
        log.info("추천 코드 사용 중지: {}", code.getCode());
    }

    /** 가입 화면에서 미리 확인할 때 (쓰지는 않음) */
    public boolean isUsable(String raw) {
        if (raw == null || raw.isBlank()) return false;
        return codeRepository.findByCode(normalize(raw)).map(SignupCode::isUsable).orElse(false);
    }

    /** 가입이 성공할 때 같은 트랜잭션 안에서 한 번 사용 처리 */
    @Transactional
    public SignupCode consume(String raw) {
        SignupCode code = codeRepository.findByCode(normalize(raw))
                .orElseThrow(() -> new BusinessException(400, "추천 코드가 올바르지 않아요."));
        if (!code.isUsable()) throw new BusinessException(400, "이미 쓸 수 없는 추천 코드예요. (" + code.getStatus() + ")");
        code.use();
        return code;
    }

    /** 대소문자/앞뒤 공백 상관없이 입력 가능 */
    public static String normalize(String raw) {
        return raw == null ? "" : raw.strip().toUpperCase(Locale.ROOT);
    }
}
