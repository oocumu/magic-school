package com.academy.api;

import com.academy.domain.ChatMessage;
import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.ChatResponse;
import com.academy.security.LoginMember;
import com.academy.service.ChatService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/**
 * 방 채팅 API (짧은 주기로 폴링하는 방식)
 *   GET  /api/rooms/{id}/chat?after={lastId}   lastId 이후 메시지 (오름차순). 없거나 0이면 최근 50개
 *   POST /api/rooms/{id}/chat   {"content"}    → 201 (방에 없으면 409, 너무 빠르면 429)
 *
 * 역할: 방 채팅 REST API: GET ?after=마지막id (폴링), POST 말하기.
 * 누가 부르나: 브라우저의 room.js (2초마다 GET)
 * 누구를 부르나: ChatService → ChatResponse JSON
 */
@RestController
@RequestMapping("/api/rooms/{roomId}/chat")
public class ChatApiController {

    private final ChatService chatService;

    public ChatApiController(ChatService chatService) {
        this.chatService = chatService;
    }

    @GetMapping
    public List<ChatResponse> list(@PathVariable("roomId") Long roomId,
                                   @RequestParam(name = "after", required = false) Long after,
                                   @AuthenticationPrincipal LoginMember me) {
        return chatService.list(me.getId(), roomId, after);
    }

    @PostMapping
    public ResponseEntity<ChatResponse> send(@PathVariable("roomId") Long roomId,
                                             @Valid @RequestBody ApiRequests.ChatSend req,
                                             @AuthenticationPrincipal LoginMember me) {
        ChatMessage saved = chatService.send(me.getId(), roomId, req.content());
        return ResponseEntity.created(URI.create("/api/rooms/" + roomId + "/chat?after=" + (saved.getId() - 1)))
                .body(ChatResponse.of(saved));
    }
}
