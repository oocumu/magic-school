package com.academy.api;

import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.InviteResponse;
import com.academy.security.LoginMember;
import com.academy.service.InviteService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/**
 * 초대장 API
 *   POST   /api/rooms/{roomId}/invites   초대장 만들기 → 201 (Location: /invites/{code})
 *   GET    /api/rooms/{roomId}/invites   (방장) 유효한 초대장 목록
 *   DELETE /api/invites/{code}           초대장 취소 → 204
 *
 * 역할: 초대장 REST API: 만들기/방장용 목록/취소.
 * 누가 부르나: 브라우저의 room.js (초대장 만들기 버튼)
 * 누구를 부르나: InviteService → InviteResponse JSON
 */
@RestController
@RequestMapping("/api")
public class InviteApiController {

    private final InviteService inviteService;

    public InviteApiController(InviteService inviteService) { this.inviteService = inviteService; }

    @PostMapping("/rooms/{roomId}/invites")
    public ResponseEntity<InviteResponse> create(@PathVariable("roomId") Long roomId,
                                                 @Valid @RequestBody(required = false) ApiRequests.InviteCreate req,
                                                 @AuthenticationPrincipal LoginMember me) {
        InviteResponse body = inviteService.createResponse(me.getId(), roomId, req == null ? null : req.message());
        return ResponseEntity.created(URI.create(body.url())).body(body);
    }

    @GetMapping("/rooms/{roomId}/invites")
    public List<InviteResponse> list(@PathVariable("roomId") Long roomId, @AuthenticationPrincipal LoginMember me) {
        return inviteService.list(me.getId(), roomId);
    }

    @DeleteMapping("/invites/{code}")
    public ResponseEntity<Void> revoke(@PathVariable("code") String code, @AuthenticationPrincipal LoginMember me) {
        inviteService.revoke(me.getId(), code);
        return ResponseEntity.noContent().build();
    }
}
