package com.academy.service;

import com.academy.domain.ChatMessage;
import com.academy.domain.Member;
import com.academy.domain.StudyRoom;
import com.academy.dto.ApiResponses.ChatResponse;
import com.academy.exception.BusinessException;
import com.academy.repository.ChatMessageRepository;
import com.academy.repository.RoomVisitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * 자습실 채팅.
 *  - 사람이 하는 말(TALK): 방에 들어와 있어야 하고, 도배 방지(10초 5번)를 통과해야 한다.
 *  - 자동 알림(SYSTEM): 입장/퇴장/자리비움/집중 시작 때 다른 서비스가 system() 으로 남긴다.
 * 내용은 그대로 저장하고, 화면에 넣을 때 이스케이프(textContent/esc)해서 XSS 를 막는다.
 *
 * 역할: 방 채팅: 최근 50개/새 메시지 조회, 말하기(검증·도배 방지), 시스템 알림 남기기.
 * 누가 부르나: ChatApiController, PresenceService·FocusService(입장/퇴장/집중 시작 알림 system())
 * 누구를 부르나: ChatMessageRepository, RoomVisitRepository, RoomService.getAccessible, ChatFloodGuard
 */
@Service
@Transactional(readOnly = true)
public class ChatService {

    private static final Logger log = LoggerFactory.getLogger(ChatService.class);
    private static final int RECENT = 50;

    private final ChatMessageRepository chatRepository;
    private final RoomVisitRepository visitRepository;
    private final RoomService roomService;
    private final ChatFloodGuard floodGuard;

    public ChatService(ChatMessageRepository chatRepository, RoomVisitRepository visitRepository,
                       RoomService roomService, ChatFloodGuard floodGuard) {
        this.chatRepository = chatRepository;
        this.visitRepository = visitRepository;
        this.roomService = roomService;
        this.floodGuard = floodGuard;
    }

    /** after 가 없거나 0 이면 최근 50개, 있으면 그 뒤에 올라온 것만 (오래된 순) */
    public List<ChatResponse> list(Long memberId, Long roomId, Long after) {
        roomService.getAccessible(memberId, roomId);
        List<ChatMessage> rows;
        if (after == null || after <= 0) {
            rows = new ArrayList<>(chatRepository.findRecent(roomId, PageRequest.of(0, RECENT)));
            Collections.reverse(rows);
        } else {
            rows = chatRepository.findAfter(roomId, after, PageRequest.of(0, 100));
        }
        return rows.stream().map(ChatResponse::of).toList();
    }

    @Transactional
    public ChatMessage send(Long memberId, Long roomId, String content) {
        roomService.getAccessible(memberId, roomId);
        var visit = visitRepository.findFirstByMemberIdAndRoomIdAndLeftAtIsNull(memberId, roomId)
                .orElseThrow(() -> new BusinessException(409, "자습실에 들어와 있어야 말할 수 있어요."));
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) throw new BusinessException("할 말을 적어 주세요.");
        if (text.length() > ChatMessage.MAX_LENGTH) throw new BusinessException("채팅은 200자까지예요.");
        if (!floodGuard.tryAcquire(memberId)) throw new BusinessException(429, "말이 너무 빨라요. 잠시 쉬어 가요.");
        Member member = visit.getMember();
        ChatMessage saved = chatRepository.save(ChatMessage.talk(visit.getRoom(), member, text));
        log.debug("채팅: 방#{} {}: {}", roomId, member.getUsername(), text);
        return saved;
    }

    /** 자동 알림 한 줄 남기기 (입장/퇴장/자리비움/집중 시작) */
    @Transactional
    public void system(StudyRoom room, String text) {
        chatRepository.save(ChatMessage.system(room, text));
    }
}
