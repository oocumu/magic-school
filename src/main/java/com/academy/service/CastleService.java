package com.academy.service;

import com.academy.domain.*;
import com.academy.dto.ApiResponses.RoomResponse;
import com.academy.exception.NotFoundException;
import com.academy.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 노크턴 성(하나로 이어진 지도) 서비스.
 * - 성 안의 문 목록: 방마다 지금 몇 명이 있는지, 내가 들어갈 수 있는지
 * - 숨겨진 비밀(이스터에그) 찾기 기록
 *
 * 역할: 성 지도 데이터: 문 목록(인원·집중 수·잠김 여부)과 숨겨진 비밀 발견 기록.
 * 누가 부르나: CastleApiController(GET /api/castle, POST /api/castle/secrets/{key}), CastlePageController(기숙사 색)
 * 누구를 부르나: RoomService.canAccess/list, StudyRoom·RoomVisit·FocusSession·SecretDiscovery·MemberBadge Repository
 */
@Service
@Transactional(readOnly = true)
public class CastleService {

    private static final Logger log = LoggerFactory.getLogger(CastleService.class);

    /** 성 안의 문 하나 */
    public record Door(Long roomId, String name, String kind, String theme, String themeLabel,
                       String house, String houseColor, String visibility,
                       boolean locked, String lockReason, long occupancy, long focusing, int capacity, boolean mine) { }

    /** 찾은 비밀 하나 */
    public record Found(String key, String emoji, String label, String hint, boolean firstTime, Long roomId) { }

    /** /api/castle 응답 전체 */
    public record CastleView(String myHouse, List<Door> doors, List<Found> secrets, int totalSecrets) { }

    private final RoomService roomService;
    private final StudyRoomRepository roomRepository;
    private final RoomVisitRepository visitRepository;
    private final FocusSessionRepository focusRepository;
    private final SecretDiscoveryRepository discoveryRepository;
    private final MemberService memberService;
    private final MemberBadgeRepository badgeRepository;

    public CastleService(RoomService roomService, StudyRoomRepository roomRepository,
                         RoomVisitRepository visitRepository, FocusSessionRepository focusRepository,
                         SecretDiscoveryRepository discoveryRepository, MemberService memberService,
                         MemberBadgeRepository badgeRepository) {
        this.roomService = roomService;
        this.roomRepository = roomRepository;
        this.visitRepository = visitRepository;
        this.focusRepository = focusRepository;
        this.discoveryRepository = discoveryRepository;
        this.memberService = memberService;
        this.badgeRepository = badgeRepository;
    }

    public CastleView view(Long memberId) {
        Member me = memberService.get(memberId);
        List<Door> doors = new ArrayList<>();
        // 1) 대연회장
        roomRepository.findCommonRooms().stream()
                .filter(StudyRoom::isGreatHall)
                .findFirst().ifPresent(r -> doors.add(door(r, "HALL", memberId)));
        // 1-1) 노크턴 대도서관
        roomRepository.findCommonRooms().stream()
                .filter(StudyRoom::isGrandLibrary)
                .findFirst().ifPresent(r -> doors.add(door(r, "LIBRARY", memberId)));
        // 2) 기숙사 휴게실 4곳 (다른 기숙사는 잠김)
        for (House h : House.values()) {
            roomRepository.findHouseLounge(h).stream().findFirst().ifPresent(r -> doors.add(door(r, "LOUNGE", memberId)));
        }
        // 3) 마법사들이 만든 방 (공개 + 내가 들어갈 수 있는 비공개)
        for (RoomResponse rr : roomService.list(memberId, null)) {
            doors.add(door(roomService.get(rr.id()), "ROOM", memberId));
        }
        // 4) 숨겨진 방: 찾아낸 것만
        for (CastleSecret s : CastleSecret.values()) {
            if (!s.isRoom() || !discoveryRepository.existsByMemberIdAndSecretKey(memberId, s)) continue;
            roomRepository.findSecretRoom(s.name()).stream().findFirst().ifPresent(r -> doors.add(door(r, "SECRET", memberId)));
        }
        List<Found> found = discoveryRepository.findByMemberIdOrderByDiscoveredAt(memberId).stream()
                .map(d -> found(d.getSecretKey(), false)).toList();
        return new CastleView(me.getHouse() == null ? null : me.getHouse().name(), doors, found, CastleSecret.values().length);
    }

    private Door door(StudyRoom r, String kind, Long memberId) {
        boolean ok = roomService.canAccess(memberId, r);
        String reason = ok ? null
                : r.isHouseLounge() ? "다른 기숙사의 휴게실이에요"
                : r.isSecret() ? "아직 찾지 못한 방이에요"
                : "초대받은 마법사만 들어갈 수 있어요";
        return new Door(r.getId(), r.getTitle(), kind, r.getTheme().name(), r.getTheme().getLabel(),
                r.getHouse() == null ? null : r.getHouse().name(),
                r.getHouse() == null ? null : r.getHouse().getColor(),
                r.getVisibility().name(), !ok, reason,
                visitRepository.countActiveInRoom(r.getId()), focusRepository.findRunningInRoom(r.getId()).size(),
                r.getMaxMembers(), r.isOwnedBy(memberId));
    }

    private Found found(CastleSecret s, boolean firstTime) {
        Long roomId = s.isRoom() ? roomRepository.findSecretRoom(s.name()).stream().findFirst().map(StudyRoom::getId).orElse(null) : null;
        return new Found(s.name(), s.getEmoji(), s.getLabel(), s.getHint(), firstTime, roomId);
    }

    /** 비밀을 찾았다! 처음이면 기록하고, 숨겨진 방이면 '비밀 탐험가' 칭호도 준다 */
    @Transactional
    public Found discover(Long memberId, String key) {
        CastleSecret secret;
        try {
            secret = CastleSecret.valueOf(key.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new NotFoundException("그런 비밀은 없어요… 아마도요 🤫");
        }
        if (discoveryRepository.existsByMemberIdAndSecretKey(memberId, secret)) return found(secret, false);
        Member m = memberService.get(memberId);
        discoveryRepository.save(new SecretDiscovery(m, secret));
        if (secret.isRoom() && !badgeRepository.existsByMemberIdAndBadge(memberId, Badge.SECRET_KEEPER)) {
            badgeRepository.save(new MemberBadge(m, Badge.SECRET_KEEPER));
        }
        log.info("비밀 발견: member={} secret={}", memberId, secret);
        return found(secret, true);
    }

    public List<Found> mySecrets(Long memberId) {
        return discoveryRepository.findByMemberIdOrderByDiscoveredAt(memberId).stream()
                .map(d -> found(d.getSecretKey(), false)).toList();
    }

    /** 성 지도에 쓰는 기숙사 색 목록 */
    public Map<String, String> houseColors() {
        Map<String, String> m = new java.util.LinkedHashMap<>();
        for (House h : House.values()) m.put(h.name(), h.getColor());
        return m;
    }
}
