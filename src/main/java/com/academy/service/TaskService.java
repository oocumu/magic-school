package com.academy.service;

import com.academy.domain.*;
import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.CheerResponse;
import com.academy.dto.ApiResponses.TaskResponse;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.CheerRepository;
import com.academy.repository.TaskPostRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * "지금 하는 일" 공유 + 응원
 *
 * 역할: "지금 하는 일" 카드 올리기/수정/삭제와 응원 보내기 (응원은 event_log 에도 기록).
 * 누가 부르나: TaskApiController
 * 누구를 부르나: TaskPostRepository, CheerRepository, RoomService, MemberService, EventLogger
 */
@Service
@Transactional(readOnly = true)
public class TaskService {

    private static final Logger log = LoggerFactory.getLogger(TaskService.class);

    private final TaskPostRepository taskRepository;
    private final CheerRepository cheerRepository;
    private final RoomService roomService;
    private final MemberService memberService;
    private final EventLogger eventLogger;

    public TaskService(TaskPostRepository taskRepository, CheerRepository cheerRepository,
                       RoomService roomService, MemberService memberService, EventLogger eventLogger) {
        this.taskRepository = taskRepository;
        this.cheerRepository = cheerRepository;
        this.roomService = roomService;
        this.memberService = memberService;
        this.eventLogger = eventLogger;
    }

    /** 최근 24시간 동안 방에 올라온 하는 일 */
    public List<TaskResponse> list(Long roomId) {
        roomService.get(roomId);
        return taskRepository.findRecentInRoom(roomId, LocalDateTime.now().minusHours(24))
                .stream().map(TaskResponse::of).toList();
    }

    @Transactional
    public TaskPost create(Long memberId, Long roomId, ApiRequests.TaskCreate req) {
        TaskPost t = taskRepository.save(new TaskPost(memberService.get(memberId), roomService.getAccessible(memberId, roomId),
                req.content().trim(), req.category()));
        log.info("하는 일 공유: 방#{} '{}'", roomId, t.getContent());
        return t;
    }

    @Transactional
    public TaskPost update(Long memberId, Long taskId, ApiRequests.TaskUpdate req) {
        TaskPost t = get(taskId);
        if (!t.isWrittenBy(memberId)) throw new ForbiddenException("내가 쓴 카드만 고칠 수 있어요.");
        String content = req.content() == null || req.content().isBlank() ? null : req.content().trim();
        t.update(content, req.status(), req.category());
        t.getMember().getNickname();   // 트랜잭션 안에서 작성자 정보를 미리 읽어 둔다(지연 로딩 오류 방지)
        return t;
    }

    @Transactional
    public void delete(Long memberId, Long taskId) {
        TaskPost t = get(taskId);
        if (!t.isWrittenBy(memberId) && !t.getRoom().isOwnedBy(memberId)) {
            throw new ForbiddenException("작성자나 방장만 지울 수 있어요.");
        }
        cheerRepository.deleteAll(cheerRepository.findByTaskId(taskId));
        taskRepository.delete(t);
    }

    @Transactional
    public Cheer cheer(Long senderId, Long taskId, ApiRequests.CheerCreate req) {
        TaskPost t = get(taskId);
        if (t.isWrittenBy(senderId)) throw new BusinessException("스스로에게는 마음속으로 응원해 주세요 :)");
        Member sender = memberService.get(senderId);
        String msg = req.message() == null || req.message().isBlank() ? null : req.message().trim();
        Cheer cheer = cheerRepository.save(new Cheer(sender, t, req.type(), msg));
        t.increaseCheer();
        // 원본 로그: refId 에 "응원 받은 사람" id 를 남겨 통계에서 받은 응원 수를 셀 수 있게 한다
        eventLogger.record(sender, t.getRoom(), EventType.CHEER, cheer.getCreatedAt(), t.getMember().getId());
        return cheer;
    }

    public List<CheerResponse> cheers(Long taskId) {
        get(taskId);
        return cheerRepository.findByTaskId(taskId).stream().map(CheerResponse::of).toList();
    }

    private TaskPost get(Long taskId) {
        return taskRepository.findById(taskId).orElseThrow(() -> new NotFoundException("하는 일 카드를 찾을 수 없어요."));
    }
}
