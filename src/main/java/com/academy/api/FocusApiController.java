package com.academy.api;

import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.FocusResponse;
import com.academy.exception.BusinessException;
import com.academy.security.LoginMember;
import com.academy.service.FocusService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/**
 * 집중 타이머 API
 *   POST /api/rooms/{roomId}/focus-sessions   타이머 시작 → 201
 *   PUT  /api/focus-sessions/{id}             {"status":"DONE"} 로 종료
 *   GET  /api/members/me/focus-sessions       내 최근 기록
 *   GET  /api/members/me/focus-sessions/running  켜져 있는 타이머 (없으면 204)
 *
 * 역할: 집중 타이머 REST API: 시작(POST)/종료(PUT status=DONE)/내 기록/켜진 타이머.
 * 누가 부르나: 브라우저의 room.js (모래시계 버튼)
 * 누구를 부르나: FocusService → FocusResponse JSON
 */
@RestController
@RequestMapping("/api")
public class FocusApiController {

    private final FocusService focusService;

    public FocusApiController(FocusService focusService) { this.focusService = focusService; }

    @PostMapping("/rooms/{roomId}/focus-sessions")
    public ResponseEntity<FocusResponse> start(@PathVariable("roomId") Long roomId,
                                               @Valid @RequestBody ApiRequests.FocusStart req,
                                               @AuthenticationPrincipal LoginMember me) {
        FocusResponse body = FocusResponse.of(focusService.start(me.getId(), roomId, req.label(), req.category()));
        return ResponseEntity.created(URI.create("/api/focus-sessions/" + body.id())).body(body);
    }

    @PutMapping("/focus-sessions/{id}")
    public FocusResponse finish(@PathVariable("id") Long id, @Valid @RequestBody ApiRequests.FocusFinish req,
                                @AuthenticationPrincipal LoginMember me) {
        if (!"DONE".equals(req.status())) throw new BusinessException("status 는 DONE 만 보낼 수 있어요.");
        return FocusResponse.of(focusService.finish(me.getId(), id));
    }

    @GetMapping("/members/me/focus-sessions")
    public List<FocusResponse> recent(@AuthenticationPrincipal LoginMember me) {
        return focusService.recent(me.getId());
    }

    @GetMapping("/members/me/focus-sessions/running")
    public ResponseEntity<FocusResponse> running(@AuthenticationPrincipal LoginMember me) {
        return focusService.running(me.getId()).map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }
}
