package com.academy.service;

import com.academy.domain.Member;
import com.academy.domain.RoomInvite;
import com.academy.domain.RoomMember;
import com.academy.domain.StudyRoom;
import com.academy.dto.ApiResponses.InviteResponse;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.RoomInviteRepository;
import com.academy.repository.RoomMemberRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 방 초대장: 만들기 / 목록 / 취소 / 받기(비공개 방 출입 권한 부여)
 *
 * 역할: 방 초대장 만들기/목록/취소/받기. 받으면 room_member 에 등록돼 비공개 방에 들어갈 수 있다.
 * 누가 부르나: InviteApiController, InvitePageController(/invites/{code})
 * 누구를 부르나: RoomInviteRepository, RoomMemberRepository, RoomService, MemberService, CodeGenerator
 */
@Service
@Transactional(readOnly = true)
public class InviteService {

    private static final Logger log = LoggerFactory.getLogger(InviteService.class);
    private static final int VALID_DAYS = 7;

    private final RoomInviteRepository inviteRepository;
    private final RoomMemberRepository roomMemberRepository;
    private final RoomService roomService;
    private final MemberService memberService;

    public InviteService(RoomInviteRepository inviteRepository, RoomMemberRepository roomMemberRepository,
                         RoomService roomService, MemberService memberService) {
        this.inviteRepository = inviteRepository;
        this.roomMemberRepository = roomMemberRepository;
        this.roomService = roomService;
        this.memberService = memberService;
    }

    /** 방에 들어갈 수 있는 사람이면 누구나 초대장을 만들 수 있다 */
    @Transactional
    public RoomInvite create(Long memberId, Long roomId, String message) {
        StudyRoom room = roomService.getAccessible(memberId, roomId);
        Member inviter = memberService.get(memberId);
        String code;
        do { code = CodeGenerator.next(8); } while (inviteRepository.existsByCode(code));
        String clean = message == null || message.isBlank() ? null : message.trim();
        RoomInvite invite = inviteRepository.save(new RoomInvite(code, room, inviter, clean, VALID_DAYS));
        log.info("초대장 발급: 방#{} by {} → {}", roomId, inviter.getUsername(), code);
        return invite;
    }

    /** 방장만 방의 초대장 목록을 볼 수 있다 */
    public List<InviteResponse> list(Long memberId, Long roomId) {
        StudyRoom room = roomService.get(roomId);
        if (!room.isOwnedBy(memberId)) throw new ForbiddenException("방장만 초대장 목록을 볼 수 있어요.");
        return inviteRepository.findByRoomId(roomId).stream().filter(RoomInvite::isUsable).map(InviteResponse::of).toList();
    }

    /** 초대장 응답 + 쓸 수 있는지 (트랜잭션 안에서 만든다) */
    public InviteView view(String code) {
        RoomInvite i = get(code);
        return new InviteView(InviteResponse.of(i), i.getRoom().getId(), i.isUsable());
    }

    public record InviteView(InviteResponse invite, Long roomId, boolean usable) { }

    @Transactional
    public InviteResponse createResponse(Long memberId, Long roomId, String message) {
        return InviteResponse.of(create(memberId, roomId, message));
    }

    public RoomInvite get(String code) {
        return inviteRepository.findByCode(code).orElseThrow(() -> new NotFoundException("초대장을 찾을 수 없어요."));
    }

    /** 초대 받기: 비공개 방이면 회원으로 등록. 돌려주는 값 = 들어갈 방 id */
    @Transactional
    public Long accept(Long memberId, String code) {
        RoomInvite invite = get(code);
        if (!invite.isUsable()) throw new BusinessException("기한이 지났거나 취소된 초대장이에요.");
        StudyRoom room = invite.getRoom();
        if (!room.isOwnedBy(memberId) && !roomMemberRepository.existsByRoomIdAndMemberId(room.getId(), memberId)) {
            roomMemberRepository.save(new RoomMember(room, memberService.get(memberId)));
            invite.use();
            log.info("초대 수락: member {} → 방#{}", memberId, room.getId());
        }
        return room.getId();
    }

    @Transactional
    public void revoke(Long memberId, String code) {
        RoomInvite invite = get(code);
        if (!invite.getRoom().isOwnedBy(memberId) && !invite.getInviter().getId().equals(memberId)) {
            throw new ForbiddenException("방장이나 초대한 사람만 취소할 수 있어요.");
        }
        invite.revoke();
    }
}
