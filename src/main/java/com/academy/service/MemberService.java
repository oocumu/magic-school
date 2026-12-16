package com.academy.service;

import com.academy.domain.Member;
import com.academy.dto.ProfileForm;
import com.academy.dto.SignupForm;
import com.academy.exception.BusinessException;
import com.academy.exception.NotFoundException;
import com.academy.repository.MemberRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/**
 * 회원 관련 비즈니스 로직 (가입, 조회, 프로필 수정, 프로필 사진)
 *
 * 역할: 회원 가입(추천 코드 사용·BCrypt 암호화)·조회·프로필/캐릭터/프로필 사진 수정.
 * 누가 부르나: AuthController, MyPageController, MemberApiController, NavModelAdvice, 그리고 여러 서비스(get)
 * 누구를 부르나: MemberRepository, PasswordEncoder, SignupCodeService.consume, FileStorageService
 */
@Service
@Transactional(readOnly = true)
public class MemberService {

    private static final Logger log = LoggerFactory.getLogger(MemberService.class);

    private final MemberRepository memberRepository;
    private final PasswordEncoder passwordEncoder;
    private final FileStorageService fileStorage;
    private final SignupCodeService signupCodeService;

    public MemberService(MemberRepository memberRepository, PasswordEncoder passwordEncoder,
                         FileStorageService fileStorage, SignupCodeService signupCodeService) {
        this.memberRepository = memberRepository;
        this.passwordEncoder = passwordEncoder;
        this.fileStorage = fileStorage;
        this.signupCodeService = signupCodeService;
    }

    @Transactional
    public Member signup(SignupForm form) {
        if (memberRepository.existsByUsername(form.getUsername())) {
            throw new BusinessException(409, "이미 사용 중인 아이디예요.");
        }
        // 관리자가 발급한 추천 코드를 한 번 사용 처리 (틀리면 예외 → 가입 전체가 취소됨)
        String code = signupCodeService.consume(form.getSignupCode()).getCode();
        // 비밀번호는 절대 그대로 저장하지 않고 BCrypt 로 암호화
        Member member = new Member(form.getUsername(), passwordEncoder.encode(form.getPassword()),
                form.getNickname(), null);
        member.startOnboarding(form.preferredHouse());   // 기숙사는 입학식에서 모자가 배정 (고른 기숙사는 희망으로만)
        member.setSignupCode(code);
        member.changeEmail(AccountService.normalizeEmail(form.getEmail()));   // 비밀번호 재설정 메일 주소
        memberRepository.save(member);
        log.info("새 마법사 입학: {} (희망 기숙사 {})", member.getUsername(), member.getPreferredHouse());
        return member;
    }

    public boolean isUsernameTaken(String username) {
        return memberRepository.existsByUsername(username);
    }

    public boolean isEmailTaken(String email) {
        String e = AccountService.normalizeEmail(email);
        return e != null && memberRepository.existsByEmailIgnoreCase(e);
    }

    /** 화면 머리줄용: 없으면 예외 대신 빈 값 (세션이 남아 있는데 회원이 지워진 경우 대비) */
    public java.util.Optional<Member> find(Long id) {
        return memberRepository.findById(id);
    }

    public Member get(Long id) {
        return memberRepository.findById(id).orElseThrow(() -> new NotFoundException("회원을 찾을 수 없어요."));
    }

    @Transactional
    public Member updateProfile(Long memberId, ProfileForm form) {
        Member m = get(memberId);
        m.updateProfile(form.getNickname(), form.getHouse(), form.getBio());
        return m;
    }

    @Transactional
    public void changeLook(Long memberId, com.academy.dto.AvatarForm form) {
        get(memberId).changeLook(form.toLook());
        log.info("캐릭터 꾸미기 저장: member {}", memberId);
    }

    /** 프로필 사진 파일 (없으면 null) */
    public org.springframework.core.io.Resource avatar(Long memberId) {
        Member m = get(memberId);
        if (m.getAvatarFileName() == null) return null;
        return fileStorage.load(FileStorageService.AVATAR_DIR, m.getAvatarFileName());
    }

    @Transactional
    public void changeAvatar(Long memberId, MultipartFile image) {
        if (image == null || image.isEmpty()) throw new BusinessException("이미지를 골라 주세요.");
        String type = image.getContentType();
        if (type == null || !type.startsWith("image/")) throw new BusinessException("이미지 파일만 올릴 수 있어요.");
        Member m = get(memberId);
        String old = m.getAvatarFileName();
        m.changeAvatar(fileStorage.store(image, FileStorageService.AVATAR_DIR));
        if (old != null) fileStorage.delete(FileStorageService.AVATAR_DIR, old);
    }
}
