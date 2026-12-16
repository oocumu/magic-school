package com.academy.service;

import com.academy.domain.*;
import com.academy.dto.ApiResponses.SharedTimetableResponse;
import com.academy.dto.ApiResponses.TimetableResponse;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.*;
import com.academy.stats.TimetableBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * 10분 단위 하루 표: 조회(실시간 계산) + 저장·공유.
 * 계산 규칙은 통계 프로그램과 같은 TimetableBuilder 를 쓴다.
 *
 * 역할: 10분 단위 하루 표를 원본 기록에서 바로 계산하고, 스냅샷으로 저장·공유·박수.
 * 누가 부르나: TimetableApiController, TimetablePageController, MyPageController
 * 누구를 부르나: FocusSession·RoomVisit·AwayPeriod·SharedTimetable Repository, TimetableBuilder, CodeGenerator
 */
@Service
@Transactional(readOnly = true)
public class TimetableService {

    private static final Logger log = LoggerFactory.getLogger(TimetableService.class);

    private final FocusSessionRepository focusRepository;
    private final RoomVisitRepository visitRepository;
    private final AwayPeriodRepository awayRepository;
    private final SharedTimetableRepository sharedRepository;
    private final MemberService memberService;

    public TimetableService(FocusSessionRepository focusRepository, RoomVisitRepository visitRepository,
                            AwayPeriodRepository awayRepository, SharedTimetableRepository sharedRepository,
                            MemberService memberService) {
        this.focusRepository = focusRepository;
        this.visitRepository = visitRepository;
        this.awayRepository = awayRepository;
        this.sharedRepository = sharedRepository;
        this.memberService = memberService;
    }

    /** 원본 기록에서 바로 계산한 하루 표 (오늘이면 켜져 있는 타이머/자리비움도 지금까지 반영) */
    public TimetableResponse build(Long memberId, LocalDate date) {
        LocalDateTime from = date.atStartOfDay(), to = from.plusDays(1), now = LocalDateTime.now();
        List<TimetableBuilder.Span> focus = new ArrayList<>();
        for (FocusSession f : focusRepository.findDoneOverlappingForMember(memberId, from, to)) {
            focus.add(new TimetableBuilder.Span(f.getStartedAt(), f.getEndedAt(), f.getCategory()));
        }
        focusRepository.findFirstByMemberIdAndStatus(memberId, FocusStatus.RUNNING)
                .filter(f -> f.getStartedAt().isBefore(to))
                .ifPresent(f -> focus.add(new TimetableBuilder.Span(f.getStartedAt(), now, f.getCategory())));
        List<TimetableBuilder.Span> visits = new ArrayList<>();
        for (RoomVisit v : visitRepository.findOverlappingForMember(memberId, from, to)) {
            LocalDateTime end = v.getLeftAt() != null ? v.getLeftAt() : now;
            visits.add(TimetableBuilder.Span.of(v.getEnteredAt(), end));
        }
        List<TimetableBuilder.Span> aways = new ArrayList<>();
        for (AwayPeriod a : awayRepository.findOverlappingForMember(memberId, from, to)) {
            aways.add(TimetableBuilder.Span.of(a.getStartedAt(), a.getEndedAt() == null ? now : a.getEndedAt()));
        }
        TimetableBuilder.Result r = TimetableBuilder.build(from, focus, visits, aways);
        return new TimetableResponse(date.toString(), r.slots(), r.focusSeconds(), r.byCategory());
    }

    /** 그날의 하루 표를 스냅샷으로 저장하고 공유 링크를 만든다 */
    @Transactional
    public SharedTimetableResponse shareResponse(Long memberId, LocalDate date, String comment) {
        return SharedTimetableResponse.of(share(memberId, date, comment));
    }

    @Transactional
    public SharedTimetable share(Long memberId, LocalDate date, String comment) {
        LocalDate d = date == null ? LocalDate.now() : date;
        if (d.isAfter(LocalDate.now())) throw new BusinessException("미래의 하루는 아직 공유할 수 없어요.");
        TimetableResponse t = build(memberId, d);
        if (t.slots().chars().allMatch(c -> c == TimetableBuilder.EMPTY)) {
            throw new BusinessException("그날은 기록이 없어서 공유할 표가 비어 있어요.");
        }
        String code;
        do { code = CodeGenerator.next(10); } while (sharedRepository.existsByCode(code));
        String clean = comment == null || comment.isBlank() ? null : comment.trim();
        SharedTimetable saved = sharedRepository.save(new SharedTimetable(code, memberService.get(memberId), d,
                t.slots(), t.focusSeconds(), clean));
        log.info("하루 표 공유: member {} {} → {}", memberId, d, code);
        return saved;
    }

    public List<SharedTimetableResponse> feed(int limit) {
        return sharedRepository.findRecent(PageRequest.of(0, limit)).stream().map(SharedTimetableResponse::of).toList();
    }

    public List<SharedTimetableResponse> mine(Long memberId) {
        return sharedRepository.findByMemberId(memberId).stream().map(SharedTimetableResponse::of).toList();
    }

    public SharedTimetable get(String code) {
        return sharedRepository.findByCode(code).orElseThrow(() -> new NotFoundException("공유된 하루 표를 찾을 수 없어요."));
    }

    /** 화면/API 용 응답 (트랜잭션 안에서 만들어야 회원 정보까지 읽을 수 있다) */
    public SharedTimetableResponse getResponse(String code) {
        return SharedTimetableResponse.of(get(code));
    }

    public boolean isOwner(Long memberId, String code) {
        return memberId != null && get(code).getMember().getId().equals(memberId);
    }

    @Transactional
    public SharedTimetableResponse cheer(Long memberId, String code) {
        SharedTimetable s = get(code);
        if (s.getMember().getId().equals(memberId)) throw new BusinessException("내 표에는 스스로 박수를 보낼 수 없어요 :)");
        s.cheer();
        return SharedTimetableResponse.of(s);
    }

    @Transactional
    public void delete(Long memberId, String code) {
        SharedTimetable s = get(code);
        if (!s.getMember().getId().equals(memberId)) throw new ForbiddenException("내가 공유한 표만 지울 수 있어요.");
        sharedRepository.delete(s);
    }
}
