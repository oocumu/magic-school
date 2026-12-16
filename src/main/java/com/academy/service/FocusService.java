package com.academy.service;

import com.academy.domain.*;
import com.academy.dto.ApiResponses.FocusResponse;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.AwayPeriodRepository;
import com.academy.repository.FocusSessionRepository;
import com.academy.repository.RoomVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * [데이터 수집기] 집중 타이머.
 * 시작/종료 시각은 브라우저가 아니라 "서버 시계" 로 기록해서 조작을 막는다.
 *
 * 역할: [데이터 수집기] 집중 타이머 시작/종료. 시각은 서버 시계로 기록한다.
 * 누가 부르나: FocusApiController, PresenceService(퇴장·자리비움 때 타이머 끄기), RoomPageController·MyPageController(조회)
 * 누구를 부르나: FocusSessionRepository, RoomVisitRepository, AwayPeriodRepository, EventLogger, ChatService.system
 */
@Service
@Transactional(readOnly = true)
public class FocusService {

    private static final Logger log = LoggerFactory.getLogger(FocusService.class);

    private final FocusSessionRepository focusRepository;
    private final RoomVisitRepository visitRepository;
    private final EventLogger eventLogger;
    private final AwayPeriodRepository awayRepository;
    private final ChatService chatService;

    public FocusService(FocusSessionRepository focusRepository, RoomVisitRepository visitRepository,
                        EventLogger eventLogger, AwayPeriodRepository awayRepository, ChatService chatService) {
        this.awayRepository = awayRepository;
        this.chatService = chatService;
        this.focusRepository = focusRepository;
        this.visitRepository = visitRepository;
        this.eventLogger = eventLogger;
    }

    @Transactional
    public FocusSession start(Long memberId, Long roomId, String label, TaskCategory category) {
        RoomVisit visit = visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId)
                .orElseThrow(() -> new BusinessException(409, "자습실에 들어와 있어야 타이머를 켤 수 있어요."));
        if (focusRepository.findFirstByMemberIdAndStatus(memberId, FocusStatus.RUNNING).isPresent()) {
            throw new BusinessException(409, "이미 모래시계가 흐르고 있어요.");
        }
        LocalDateTime now = LocalDateTime.now();
        // 자리비움 중이었다면 돌아온 것으로 처리
        awayRepository.findFirstByMemberIdAndEndedAtIsNull(memberId).ifPresent(a -> {
            a.end(now);
            eventLogger.record(a.getMember(), a.getRoom(), EventType.AWAY_END, now, a.getId());
        });
        String cleanLabel = (label == null || label.isBlank()) ? "조용히 집중" : label.trim();
        FocusSession session = focusRepository.save(new FocusSession(visit.getMember(), visit.getRoom(), cleanLabel, category, now));
        eventLogger.record(visit.getMember(), visit.getRoom(), EventType.FOCUS_START, now, session.getId());
        chatService.system(visit.getRoom(), visit.getMember().getNickname() + " 님이 " + session.getCategory().getLabel() + " 집중을 시작했어요");
        log.info("집중 시작: {} '{}'", visit.getMember().getUsername(), cleanLabel);
        return session;
    }

    @Transactional
    public FocusSession finish(Long memberId, Long sessionId) {
        FocusSession s = focusRepository.findById(sessionId)
                .orElseThrow(() -> new NotFoundException("타이머 기록을 찾을 수 없어요."));
        if (!s.getMember().getId().equals(memberId)) throw new ForbiddenException("내 타이머만 멈출 수 있어요.");
        if (!s.isRunning()) throw new BusinessException(409, "이미 끝난 타이머예요.");
        end(s, LocalDateTime.now());
        return s;
    }

    /** 퇴장할 때 켜져 있던 타이머를 함께 끈다 */
    @Transactional
    public void finishRunningIfAny(Long memberId, LocalDateTime at) {
        focusRepository.findFirstByMemberIdAndStatus(memberId, FocusStatus.RUNNING).ifPresent(s -> end(s, at));
    }

    public Optional<FocusResponse> running(Long memberId) {
        return focusRepository.findFirstByMemberIdAndStatus(memberId, FocusStatus.RUNNING).map(FocusResponse::of);
    }

    public List<FocusResponse> recent(Long memberId) {
        return focusRepository.findTop10ByMemberIdAndStatusOrderByStartedAtDesc(memberId, FocusStatus.DONE)
                .stream().map(FocusResponse::of).toList();
    }

    private void end(FocusSession s, LocalDateTime at) {
        s.finish(at.isBefore(s.getStartedAt()) ? s.getStartedAt() : at);
        eventLogger.record(s.getMember(), s.getRoom(), EventType.FOCUS_END, s.getEndedAt(), s.getId());
        log.info("집중 종료: {} {}초", s.getMember().getUsername(), s.getFocusSeconds());
    }
}
