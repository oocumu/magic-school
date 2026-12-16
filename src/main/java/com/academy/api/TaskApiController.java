package com.academy.api;

import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.CheerResponse;
import com.academy.dto.ApiResponses.TaskResponse;
import com.academy.security.LoginMember;
import com.academy.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

/**
 * 하는 일 카드 + 응원 API
 *   GET    /api/rooms/{roomId}/tasks     방의 하는 일 목록
 *   POST   /api/rooms/{roomId}/tasks     공유하기 → 201
 *   PUT    /api/tasks/{id}               내용/상태(DOING→DONE) 수정
 *   DELETE /api/tasks/{id}               삭제 → 204
 *   GET    /api/tasks/{id}/cheers        받은 응원 목록
 *   POST   /api/tasks/{id}/cheers        응원 보내기 → 201
 *
 * 역할: "하는 일" 카드 + 응원 REST API.
 * 누가 부르나: 브라우저의 room.js (5초마다 목록, 카드 올리기·완료·응원 버튼)
 * 누구를 부르나: TaskService → TaskResponse·CheerResponse JSON
 */
@RestController
@RequestMapping("/api")
public class TaskApiController {

    private final TaskService taskService;

    public TaskApiController(TaskService taskService) { this.taskService = taskService; }

    @GetMapping("/rooms/{roomId}/tasks")
    public List<TaskResponse> list(@PathVariable("roomId") Long roomId) {
        return taskService.list(roomId);
    }

    @PostMapping("/rooms/{roomId}/tasks")
    public ResponseEntity<TaskResponse> create(@PathVariable("roomId") Long roomId,
                                               @Valid @RequestBody ApiRequests.TaskCreate req,
                                               @AuthenticationPrincipal LoginMember me) {
        TaskResponse body = TaskResponse.of(taskService.create(me.getId(), roomId, req));
        return ResponseEntity.created(URI.create("/api/tasks/" + body.id())).body(body);
    }

    @PutMapping("/tasks/{id}")
    public TaskResponse update(@PathVariable("id") Long id, @Valid @RequestBody ApiRequests.TaskUpdate req,
                               @AuthenticationPrincipal LoginMember me) {
        return TaskResponse.of(taskService.update(me.getId(), id, req));
    }

    @DeleteMapping("/tasks/{id}")
    public ResponseEntity<Void> delete(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me) {
        taskService.delete(me.getId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/tasks/{id}/cheers")
    public List<CheerResponse> cheers(@PathVariable("id") Long id) {
        return taskService.cheers(id);
    }

    @PostMapping("/tasks/{id}/cheers")
    public ResponseEntity<CheerResponse> cheer(@PathVariable("id") Long id, @Valid @RequestBody ApiRequests.CheerCreate req,
                                               @AuthenticationPrincipal LoginMember me) {
        CheerResponse body = CheerResponse.of(taskService.cheer(me.getId(), id, req));
        return ResponseEntity.created(URI.create("/api/tasks/" + id + "/cheers/" + body.id())).body(body);
    }
}
