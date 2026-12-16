package com.academy.service;

import com.academy.domain.*;
import com.academy.dto.ApiResponses.MemberSummary;
import com.academy.dto.ApiResponses.PresenceResponse;
import com.academy.exception.BusinessException;
import com.academy.repository.AwayPeriodRepository;
import com.academy.repository.FocusSessionRepository;
import com.academy.repository.RoomVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * "같이 있어요" 기능: 입장/퇴장/heartbeat.
 * 모든 입장과 퇴장은 room_visit(방문 기록)과 event_log(원본 로그)에 남는다.
 *
 * 역할: [데이터 수집기] 입장/heartbeat/퇴장/자리비움 + 3D 위치. 1분마다 끊긴 방문 자동 퇴장.
 * 누가 부르나: PresenceApiController(/api/rooms/{id}/presence), 스케줄러(sweepStaleVisits)
 * 누구를 부르나: RoomVisitRepository, AwayPeriodRepository, RoomService, FocusService, EventLogger, ChatService, PositionStore
 */
@Service
@Transactional(readOnly = true)
public class PresenceService {

    private static final Logger log = LoggerFactory.getLogger(PresenceService.class);
    /** 이 시간 동안 heartbeat 가 없으면 창을 닫은 것으로 보고 자동 퇴장 */
    private static final long STALE_SECONDS = 120;

    private final RoomVisitRepository visitRepository;
    private final FocusSessionRepository focusRepository;
    private final RoomService roomService;
    private final MemberService memberService;
    private final FocusService focusService;
    private final EventLogger eventLogger;
    private final AwayPeriodRepository awayRepository;
    private final PositionStore positionStore;
    private final ChatService chatService;

    public PresenceService(RoomVisitRepository visitRepository, FocusSessionRepository focusRepository,
                           RoomService roomService, MemberService memberService,
                           FocusService focusService, EventLogger eventLogger,
                           AwayPeriodRepository awayRepository, PositionStore positionStore, ChatService chatService) {
        this.awayRepository = awayRepository;
        this.positionStore = positionStore;
        this.chatService = chatService;
        this.visitRepository = visitRepository;
        this.focusRepository = focusRepository;
        this.roomService = roomService;
        this.memberService = memberService;
        this.focusService = focusService;
        this.eventLogger = eventLogger;
    }

    /** 입장. 이미 들어와 있으면 그대로 두고, 다른 방에 있었다면 그 방에서는 퇴장 처리. */
    @Transactional
    public boolean enter(Long memberId, Long roomId) {
        LocalDateTime now = LocalDateTime.now();
        var existing = visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId);
        if (existing.isPresent()) {
            existing.get().touch(now);
            return false;
        }
        StudyRoom room = roomService.getAccessible(memberId, roomId);
        if (visitRepository.countActiveInRoom(roomId) >= room.getMaxMembers()) {
            throw new BusinessException(409, "자리가 꽉 찼어요. 조금 뒤에 다시 와 주세요!");
        }
        for (RoomVisit other : visitRepository.findByMemberIdAndLeftAtIsNull(memberId)) {
            close(other, now);
        }
        Member member = memberService.get(memberId);
        visitRepository.save(new RoomVisit(member, room, now));
        eventLogger.record(member, room, EventType.ENTER, now, null);
        chatService.system(room, member.getNickname() + " 님이 들어왔어요");
        log.info("입장: {} -> 방#{}", member.getUsername(), roomId);
        return true;
    }

    @Transactional
    public void heartbeat(Long memberId, Long roomId) {
        visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId)
                .orElseThrow(() -> new BusinessException(409, "방에 들어와 있지 않아요."))
                .touch(LocalDateTime.now());
    }

    @Transactional
    public void leave(Long memberId, Long roomId) {
        visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId)
                .ifPresent(v -> close(v, LocalDateTime.now()));
    }

    /** 방에 지금 있는 사람 목록 + 각자 집중 중인지, 자리비움인지 */
    public List<PresenceResponse> list(Long roomId) {
        Map<Long, FocusSession> running = focusRepository.findRunningInRoom(roomId).stream()
                .collect(Collectors.toMap(f -> f.getMember().getId(), Function.identity(), (a, b) -> a));
        java.util.Set<Long> away = new java.util.HashSet<>(awayRepository.findAwayMemberIdsInRoom(roomId));
        return visitRepository.findActiveInRoom(roomId).stream().map(v -> {
            FocusSession f = running.get(v.getMember().getId());
            return new PresenceResponse(MemberSummary.of(v.getMember()), v.getEnteredAt(),
                    f != null, f == null ? null : f.getStartedAt(), f == null ? null : f.getLabel(),
                    f == null ? null : f.getCategory().name(), away.contains(v.getMember().getId()));
        }).toList();
    }

    /**
     * 자리비움 켜기/끄기.
     * AWAY: 켜져 있던 타이머를 끄고 자리비움 구간을 연다 → 이 시간은 하루 표/머문 시간에서 빠진다.
     * ACTIVE: 자리비움 구간을 닫는다.
     */
    @Transactional
    public void changeStatus(Long memberId, Long roomId, String status) {
        RoomVisit visit = visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId)
                .orElseThrow(() -> new BusinessException(409, "방에 들어와 있지 않아요."));
        LocalDateTime now = LocalDateTime.now();
        visit.touch(now);
        var open = awayRepository.findFirstByMemberIdAndEndedAtIsNull(memberId);
        if ("AWAY".equals(status)) {
            if (open.isPresent()) return;
            focusService.finishRunningIfAny(memberId, now);
            awayRepository.save(new AwayPeriod(visit.getMember(), visit.getRoom(), now));
            eventLogger.record(visit.getMember(), visit.getRoom(), EventType.AWAY_START, now, null);
            chatService.system(visit.getRoom(), visit.getMember().getNickname() + " 님이 자리를 비웠어요");
            log.info("자리비움: {} (방#{})", visit.getMember().getUsername(), roomId);
        } else {
            open.ifPresent(a -> {
                endAway(a, now);
                chatService.system(visit.getRoom(), visit.getMember().getNickname() + " 님이 돌아왔어요");
            });
        }
    }

    /** 3D 방 위치 저장 (메모리) */
    public void updatePosition(Long memberId, Long roomId, double x, double z, double facing, boolean sitting) {
        if (!isPresent(memberId, roomId)) throw new BusinessException(409, "방에 들어와 있지 않아요.");
        positionStore.put(roomId, memberId, x, z, facing, sitting);
    }

    public List<com.academy.dto.ApiResponses.PositionResponse> positions(Long roomId) {
        return positionStore.list(roomId);
    }

    private void endAway(AwayPeriod a, LocalDateTime at) {
        a.end(at);
        eventLogger.record(a.getMember(), a.getRoom(), EventType.AWAY_END, a.getEndedAt(), a.getId());
    }

    public boolean isPresent(Long memberId, Long roomId) {
        return visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId).isPresent();
    }

    /** 1분마다: 창을 그냥 닫아 heartbeat 가 끊긴 사람을 마지막 신호 시각 기준으로 퇴장 처리 */
    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    @Transactional
    public void sweepStaleVisits() {
        LocalDateTime threshold = LocalDateTime.now().minusSeconds(STALE_SECONDS);
        List<RoomVisit> stale = visitRepository.findByLeftAtIsNullAndLastSeenAtBefore(threshold);
        for (RoomVisit v : stale) close(v, v.getLastSeenAt());
        if (!stale.isEmpty()) log.info("응답 없는 방문 {}건 자동 퇴장", stale.size());
    }

    private void close(RoomVisit visit, LocalDateTime at) {
        focusService.finishRunningIfAny(visit.getMember().getId(), at);
        awayRepository.findFirstByMemberIdAndEndedAtIsNull(visit.getMember().getId()).ifPresent(a -> endAway(a, at));
        positionStore.remove(visit.getRoom().getId(), visit.getMember().getId());
        visit.leave(at);
        eventLogger.record(visit.getMember(), visit.getRoom(), EventType.LEAVE, at, visit.getId());
        chatService.system(visit.getRoom(), visit.getMember().getNickname() + " 님이 나갔어요");
        log.info("퇴장: {} <- 방#{} ({}초 머묾)", visit.getMember().getUsername(), visit.getRoom().getId(), visit.stayedSeconds());
    }
}
