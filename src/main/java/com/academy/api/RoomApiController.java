package com.academy.api;

import com.academy.domain.StudyRoom;
import com.academy.dto.ApiResponses.RoomResponse;
import com.academy.dto.RoomForm;
import com.academy.security.LoginMember;
import com.academy.service.RoomService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/**
 * 자습실 REST API (JSON)
 *   GET    /api/rooms          200 목록
 *   POST   /api/rooms          201 생성 (Location 헤더)
 *   GET    /api/rooms/{id}     200 / 404
 *   PUT    /api/rooms/{id}     200 / 403
 *   DELETE /api/rooms/{id}     204 / 403 / 409
 */
@RestController
@RequestMapping("/api/rooms")
public class RoomApiController {

    private final RoomService roomService;

    public RoomApiController(RoomService roomService) { this.roomService = roomService; }

    @GetMapping
    public List<RoomResponse> list(@RequestParam(name = "q", required = false) String q,
                                   @AuthenticationPrincipal LoginMember me) {
        return roomService.list(me == null ? null : me.getId(), q);
    }

    @PostMapping
    public ResponseEntity<RoomResponse> create(@Valid @RequestBody RoomForm form, @AuthenticationPrincipal LoginMember me) {
        StudyRoom room = roomService.create(me.getId(), form);
        return ResponseEntity.created(URI.create("/api/rooms/" + room.getId())).body(roomService.getResponse(room.getId()));
    }

    @GetMapping("/{id}")
    public RoomResponse get(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me) {
        roomService.getAccessible(me == null ? null : me.getId(), id);
        return roomService.getResponse(id);
    }

    @PutMapping("/{id}")
    public RoomResponse update(@PathVariable("id") Long id, @Valid @RequestBody RoomForm form,
                               @AuthenticationPrincipal LoginMember me) {
        roomService.update(me.getId(), id, form);
        return roomService.getResponse(id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me) {
        roomService.delete(me.getId(), id);
        return ResponseEntity.noContent().build();
    }
}
