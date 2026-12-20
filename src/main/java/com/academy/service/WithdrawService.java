package com.academy.service;

import com.academy.domain.Member;
import com.academy.domain.RoomVisit;
import com.academy.exception.BusinessException;
import com.academy.exception.NotFoundException;
import com.academy.repository.MemberRepository;
import com.academy.repository.RoomVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * 회원 탈퇴. 방문·집중 기록과 통계는 "떠난 마법사"로 남기고(다른 사람의 통계가 깨지지 않게),
 * 아이디·이메일·프로필 사진·공유한 하루 표처럼 개인을 알아볼 수 있는 것은 지운다.
 */
@Service
public class WithdrawService {

    private static final Logger log = LoggerFactory.getLogger(WithdrawService.class);

    private final MemberRepository memberRepository;
    private final RoomVisitRepository visitRepository;
    private final PresenceService presenceService;
    private final FileStorageService fileStorage;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbc;

    public WithdrawService(MemberRepository memberRepository, RoomVisitRepository visitRepository,
                           PresenceService presenceService, FileStorageService fileStorage,
                           PasswordEncoder passwordEncoder, JdbcTemplate jdbc) {
        this.memberRepository = memberRepository;
        this.visitRepository = visitRepository;
        this.presenceService = presenceService;
        this.fileStorage = fileStorage;
        this.passwordEncoder = passwordEncoder;
        this.jdbc = jdbc;
    }

    @Transactional
    public void withdraw(Long memberId, String password) {
        Member m = memberRepository.findById(memberId).orElseThrow(() -> new NotFoundException("회원을 찾을 수 없어요."));
        if (m.isAdmin()) throw new BusinessException("관리자 계정은 탈퇴할 수 없어요.");
        if (password == null || !passwordEncoder.matches(password, m.getPassword())) {
            throw new BusinessException("비밀번호가 맞지 않아요.");
        }
        for (RoomVisit v : visitRepository.findByMemberIdAndLeftAtIsNull(memberId)) {
            presenceService.leave(memberId, v.getRoom().getId());    // 방에 있으면 나가기 + 켜진 타이머 끄기
        }
        if (m.getAvatarFileName() != null) fileStorage.delete(FileStorageService.AVATAR_DIR, m.getAvatarFileName());
        jdbc.update("delete from password_reset_token where member_id = ?", memberId);
        jdbc.update("delete from shared_timetable where member_id = ?", memberId);
        jdbc.update("delete from room_member where member_id = ?", memberId);
        String username = m.getUsername();
        m.withdraw(passwordEncoder.encode(UUID.randomUUID().toString()));
        log.info("회원 탈퇴: {} (#{})", username, memberId);
    }
}
