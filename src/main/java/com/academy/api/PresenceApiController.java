package com.academy.api;

import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.PositionResponse;
import com.academy.dto.ApiResponses.PresenceResponse;
import com.academy.service.RoomService;
import jakarta.validation.Valid;
import com.academy.security.LoginMember;
import com.academy.service.PresenceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * "지금 방에 있음" 이라는 자원(presence)을 다루는 API
 *   GET    /api/rooms/{id}/presence   지금 있는 사람들
 *   POST   /api/rooms/{id}/presence   입장  → 201 (이미 있으면 200)
 *   PUT    /api/rooms/{id}/presence   heartbeat(아직 있어요) → 204
 *   DELETE /api/rooms/{id}/presence   퇴장  → 204
 *   PUT    /api/rooms/{id}/presence/status   자리비움 {"status":"AWAY"|"ACTIVE"} → 204
 *   GET    /api/rooms/{id}/positions         3D 방 안의 위치들 (메모리)
 *   PUT    /api/rooms/{id}/positions/me      내 위치 {"x","z","facing","sitting"} → 204
 *
 * 역할: "방에 있음" REST API: 입장 POST / heartbeat PUT / 퇴장 DELETE / 자리비움 / 3D 위치.
 * 누가 부르나: 브라우저의 room.js (입장 즉시, 30초마다 heartbeat, 5초마다 목록, 1초마다 위치)
 * 누구를 부르나: PresenceService, RoomService.getAccessible → PresenceResponse·PositionResponse JSON
 */
@RestController
@RequestMapping("/api/rooms/{roomId}")
public class PresenceApiController {

    private final PresenceService presenceService;
    private final RoomService roomService;

    public PresenceApiController(PresenceService presenceService, RoomService roomService) {
        this.presenceService = presenceService;
        this.roomService = roomService;
    }

    @GetMapping("/presence")
    public List<PresenceResponse> list(@PathVariable("roomId") Long roomId, @AuthenticationPrincipal LoginMember me) {
        roomService.getAccessible(me.getId(), roomId);
        return presenceService.list(roomId);
    }

    @PutMapping("/presence/status")
    public ResponseEntity<Void> status(@PathVariable("roomId") Long roomId, @Valid @RequestBody ApiRequests.StatusUpdate req,
                                       @AuthenticationPrincipal LoginMember me) {
        presenceService.changeStatus(me.getId(), roomId, req.status());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/positions")
    public List<PositionResponse> positions(@PathVariable("roomId") Long roomId) {
        return presenceService.positions(roomId);
    }

    @PutMapping("/positions/me")
    public ResponseEntity<Void> move(@PathVariable("roomId") Long roomId, @Valid @RequestBody ApiRequests.PositionUpdate req,
                                     @AuthenticationPrincipal LoginMember me) {
        presenceService.updatePosition(me.getId(), roomId, req.x(), req.z(), req.facing(), Boolean.TRUE.equals(req.sitting()));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/presence")
    public ResponseEntity<List<PresenceResponse>> enter(@PathVariable("roomId") Long roomId, @AuthenticationPrincipal LoginMember me) {
        boolean created = presenceService.enter(me.getId(), roomId);
        return ResponseEntity.status(created ? HttpStatus.CREATED : HttpStatus.OK).body(presenceService.list(roomId));
    }

    @PutMapping("/presence")
    public ResponseEntity<Void> heartbeat(@PathVariable("roomId") Long roomId, @AuthenticationPrincipal LoginMember me) {
        presenceService.heartbeat(me.getId(), roomId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/presence")
    public ResponseEntity<Void> leave(@PathVariable("roomId") Long roomId, @AuthenticationPrincipal LoginMember me) {
        presenceService.leave(me.getId(), roomId);
        return ResponseEntity.noContent().build();
    }
}
