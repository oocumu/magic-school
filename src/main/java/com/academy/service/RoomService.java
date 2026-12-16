package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.domain.Role;
import com.academy.domain.RoomFile;
import com.academy.domain.StudyRoom;
import com.academy.domain.RoomTheme;
import com.academy.dto.ApiResponses.RoomResponse;
import com.academy.dto.RoomForm;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 자습실 만들기/조회/수정/삭제
 *
 * 역할: 자습실 만들기/조회/수정/삭제와 출입 권한 판단(canAccess: 휴게실·숨겨진 방·비공개 방).
 * 누가 부르나: RoomPageController, RoomApiController, HomeController, CastleService, PresenceService, ChatService 등 거의 모두
 * 누구를 부르나: StudyRoomRepository, RoomVisitRepository, RoomMemberRepository, 삭제 때 딸린 기록 Repository 들, FileStorageService
 */
@Service
@Transactional(readOnly = true)
public class RoomService {

    private static final Logger log = LoggerFactory.getLogger(RoomService.class);

    private final StudyRoomRepository roomRepository;
    private final RoomVisitRepository visitRepository;
    private final MemberService memberService;
    private final CheerRepository cheerRepository;
    private final TaskPostRepository taskRepository;
    private final RoomFileRepository fileRepository;
    private final FocusSessionRepository focusRepository;
    private final EventLogRepository eventLogRepository;
    private final RoomHourlyStatRepository hourlyStatRepository;
    private final FileStorageService fileStorage;
    private final RoomMemberRepository roomMemberRepository;
    private final RoomInviteRepository inviteRepository;
    private final AwayPeriodRepository awayRepository;
    private final ChatMessageRepository chatRepository;
    private final com.academy.repository.SecretDiscoveryRepository discoveryRepository;

    public RoomService(StudyRoomRepository roomRepository, RoomVisitRepository visitRepository,
                       MemberService memberService, CheerRepository cheerRepository,
                       TaskPostRepository taskRepository, RoomFileRepository fileRepository,
                       FocusSessionRepository focusRepository, EventLogRepository eventLogRepository,
                       RoomHourlyStatRepository hourlyStatRepository, FileStorageService fileStorage,
                       RoomMemberRepository roomMemberRepository, RoomInviteRepository inviteRepository,
                       AwayPeriodRepository awayRepository, ChatMessageRepository chatRepository,
                       com.academy.repository.SecretDiscoveryRepository discoveryRepository) {
        this.discoveryRepository = discoveryRepository;
        this.roomMemberRepository = roomMemberRepository;
        this.inviteRepository = inviteRepository;
        this.awayRepository = awayRepository;
        this.chatRepository = chatRepository;
        this.roomRepository = roomRepository;
        this.visitRepository = visitRepository;
        this.memberService = memberService;
        this.cheerRepository = cheerRepository;
        this.taskRepository = taskRepository;
        this.fileRepository = fileRepository;
        this.focusRepository = focusRepository;
        this.eventLogRepository = eventLogRepository;
        this.hourlyStatRepository = hourlyStatRepository;
        this.fileStorage = fileStorage;
    }

    /**
     * 방 목록 (+ 지금 있는 인원). keyword 가 있으면 제목 검색.
     * 공용 방(대연회장)은 빼고, 비공개 방은 방장/등록 회원에게만 보여 준다. memberId 가 null 이면 비회원.
     */
    public List<RoomResponse> list(Long memberId, String keyword) {
        List<StudyRoom> rooms = (keyword == null || keyword.isBlank())
                ? roomRepository.findAllWithOwner()
                : roomRepository.findByTitleContainingOrderByCreatedAtDesc(keyword.trim());
        List<Long> joined = memberId == null ? List.of() : roomMemberRepository.findRoomIdsByMemberId(memberId);
        return rooms.stream()
                .filter(r -> !r.isCommon())
                .filter(r -> !r.isPrivate() || (memberId != null && (r.isOwnedBy(memberId) || joined.contains(r.getId()))))
                .map(r -> RoomResponse.of(r, visitRepository.countActiveInRoom(r.getId())))
                .toList();
    }

    /** 공용 방(대연회장). 없으면 null */
    public RoomResponse commonRoom() {
        return roomRepository.findCommonRooms().stream().filter(StudyRoom::isGreatHall).findFirst()
                .map(r -> RoomResponse.of(r, visitRepository.countActiveInRoom(r.getId()))).orElse(null);
    }

    /** 기숙사 휴게실 4개 (STAR, MOON, DAWN, FOREST 순서) */
    public List<RoomResponse> houseLounges() {
        return java.util.Arrays.stream(House.values())
                .flatMap(h -> roomRepository.findHouseLounge(h).stream().limit(1))
                .map(r -> RoomResponse.of(r, visitRepository.countActiveInRoom(r.getId())))
                .toList();
    }

    /** 그 기숙사의 휴게실 (없으면 404) */
    public StudyRoom loungeOf(House house) {
        return roomRepository.findHouseLounge(house).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("휴게실이 아직 열리지 않았어요."));
    }

    /**
     * 이 회원이 방에 들어갈 수 있나?
     * - 기숙사 휴게실: 그 기숙사 마법사와 관리자만
     * - 공개/대연회장: 누구나
     * - 비공개 방: 방장과 초대받은 회원만
     */
    public boolean canAccess(Long memberId, StudyRoom room) {
        if (room.isHouseLounge()) return canEnterLounge(memberId, room);
        if (room.isSecret()) return hasFound(memberId, room);
        if (!room.isPrivate() || room.isCommon()) return true;
        return memberId != null && (room.isOwnedBy(memberId) || roomMemberRepository.existsByRoomIdAndMemberId(room.getId(), memberId));
    }

    private boolean canEnterLounge(Long memberId, StudyRoom room) {
        if (memberId == null) return false;
        Member m = memberService.get(memberId);
        return m.getRole() == Role.ADMIN || (m.getHouse() != null && m.getHouse() == room.getHouse());
    }

    /** 숨겨진 방: 그 비밀을 찾아낸 마법사와 관리자만 */
    private boolean hasFound(Long memberId, StudyRoom room) {
        if (memberId == null) return false;
        Member m = memberService.get(memberId);
        return m.getRole() == Role.ADMIN || discoveryRepository.existsByMemberIdAndSecretKey(memberId,
                com.academy.domain.CastleSecret.valueOf(room.getSecret()));
    }

    /** 들어갈 수 없으면 403 */
    public StudyRoom getAccessible(Long memberId, Long roomId) {
        StudyRoom room = get(roomId);
        if (!canAccess(memberId, room)) {
            throw new ForbiddenException(room.isHouseLounge()
                    ? "다른 기숙사의 휴게실이에요. 문이 열리지 않아요 🔒"
                    : room.isSecret() ? "아직 찾지 못한 방이에요. 성 어딘가에 입구가 숨어 있어요 🗝️"
                    : "초대받은 마법사만 들어갈 수 있는 비밀의 방이에요.");
        }
        return room;
    }

    public StudyRoom get(Long roomId) {
        return roomRepository.findById(roomId).orElseThrow(() -> new NotFoundException("자습실을 찾을 수 없어요."));
    }

    public RoomResponse getResponse(Long roomId) {
        StudyRoom r = get(roomId);
        return RoomResponse.of(r, visitRepository.countActiveInRoom(roomId));
    }

    @Transactional
    public StudyRoom create(Long memberId, RoomForm form) {
        Member owner = memberService.get(memberId);
        if (!form.getTheme().isSelectable()) throw new BusinessException("대연회장·휴게실 테마는 공용 방 전용이에요.");
        StudyRoom room = roomRepository.save(new StudyRoom(form.getTitle(), form.getDescription(),
                form.getTheme(), form.getMaxMembers(), form.getVisibility(), owner));
        log.info("자습실 생성: #{} {} by {}", room.getId(), room.getTitle(), owner.getUsername());
        return room;
    }

    @Transactional
    public StudyRoom update(Long memberId, Long roomId, RoomForm form) {
        StudyRoom room = getOwnedRoom(memberId, roomId);
        if (room.isCommon()) throw new BusinessException("공용 방(대연회장·휴게실)은 꾸밀 수 없어요.");
        if (!form.getTheme().isSelectable()) throw new BusinessException("대연회장·휴게실 테마는 공용 방 전용이에요.");
        long now = visitRepository.countActiveInRoom(roomId);
        if (form.getMaxMembers() < now) {
            throw new BusinessException("지금 " + now + "명이 있어서 정원을 그보다 줄일 수 없어요.");
        }
        room.update(form.getTitle(), form.getDescription(), form.getTheme(), form.getMaxMembers(), form.getVisibility());
        return room;
    }

    /** 방과 방에 딸린 기록을 모두 지운다. (사람이 남아 있으면 불가) */
    @Transactional
    public void delete(Long memberId, Long roomId) {
        StudyRoom room = getOwnedRoom(memberId, roomId);
        if (room.isCommon()) throw new BusinessException("공용 방(대연회장·휴게실)은 닫을 수 없어요.");
        if (visitRepository.countActiveInRoom(roomId) > 0) {
            throw new BusinessException(409, "아직 방에 마법사가 있어요. 모두 나간 뒤에 닫을 수 있어요.");
        }
        for (RoomFile f : fileRepository.findByRoomId(roomId)) {
            fileStorage.delete(FileStorageService.ROOM_DIR, f.getStoredName());
        }
        cheerRepository.deleteByRoomId(roomId);
        taskRepository.deleteByRoomId(roomId);
        fileRepository.deleteByRoomId(roomId);
        focusRepository.deleteByRoomId(roomId);
        visitRepository.deleteByRoomId(roomId);
        eventLogRepository.deleteByRoomId(roomId);
        hourlyStatRepository.deleteByRoomId(roomId);
        awayRepository.deleteByRoomId(roomId);
        inviteRepository.deleteByRoomId(roomId);
        roomMemberRepository.deleteByRoomId(roomId);
        chatRepository.deleteByRoomId(roomId);
        roomRepository.delete(room);
        log.info("자습실 삭제: #{} by member {}", roomId, memberId);
    }

    private StudyRoom getOwnedRoom(Long memberId, Long roomId) {
        StudyRoom room = get(roomId);
        if (!room.isOwnedBy(memberId)) throw new ForbiddenException("방장만 할 수 있어요.");
        return room;
    }
}
