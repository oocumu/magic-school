package com.academy.api;

import com.academy.dto.ApiRequests;
import com.academy.dto.ApiResponses.SharedTimetableResponse;
import com.academy.dto.ApiResponses.TimetableResponse;
import com.academy.security.LoginMember;
import com.academy.service.TimetableService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;

/**
 * 10분 단위 하루 표 API
 *   GET    /api/members/me/timetable?date=2026-12-06   내 하루 표 (원본 기록에서 바로 계산)
 *   POST   /api/timetables                 하루 표 저장·공유 → 201 (Location: /timetables/{code})
 *   GET    /api/timetables                 최근 공유된 표들
 *   GET    /api/timetables/{code}          공유된 표 하나 (링크만 있으면 누구나)
 *   POST   /api/timetables/{code}/cheers   박수 보내기
 *   DELETE /api/timetables/{code}          내가 공유한 표 지우기 → 204
 *
 * 역할: 10분 하루 표 REST API: 내 표 계산, 공유하기, 공유 목록/하나, 박수, 삭제.
 * 누가 부르나: 브라우저의 timetable.js (마이페이지·하루 표 화면)
 * 누구를 부르나: TimetableService → TimetableResponse·SharedTimetableResponse JSON
 */
@RestController
@RequestMapping("/api")
public class TimetableApiController {

    private final TimetableService timetableService;

    public TimetableApiController(TimetableService timetableService) { this.timetableService = timetableService; }

    @GetMapping("/members/me/timetable")
    public TimetableResponse mine(@RequestParam(name = "date", required = false)
                                  @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                  @AuthenticationPrincipal LoginMember me) {
        return timetableService.build(me.getId(), date == null ? LocalDate.now() : date);
    }

    @PostMapping("/timetables")
    public ResponseEntity<SharedTimetableResponse> share(@Valid @RequestBody ApiRequests.TimetableShare req,
                                                         @AuthenticationPrincipal LoginMember me) {
        SharedTimetableResponse body = timetableService.shareResponse(me.getId(), req.date(), req.comment());
        return ResponseEntity.created(URI.create(body.url())).body(body);
    }

    @GetMapping("/timetables")
    public List<SharedTimetableResponse> feed() {
        return timetableService.feed(30);
    }

    @GetMapping("/timetables/{code}")
    public SharedTimetableResponse get(@PathVariable("code") String code) {
        return timetableService.getResponse(code);
    }

    @PostMapping("/timetables/{code}/cheers")
    public SharedTimetableResponse cheer(@PathVariable("code") String code, @AuthenticationPrincipal LoginMember me) {
        return timetableService.cheer(me.getId(), code);
    }

    @DeleteMapping("/timetables/{code}")
    public ResponseEntity<Void> delete(@PathVariable("code") String code, @AuthenticationPrincipal LoginMember me) {
        timetableService.delete(me.getId(), code);
        return ResponseEntity.noContent().build();
    }
}
