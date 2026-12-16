package com.academy.api;

import com.academy.security.LoginMember;
import com.academy.service.CastleService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 노크턴 성 API
 *   GET  /api/castle                  성 안의 문 목록 (인원·집중 수·잠김) + 내가 찾은 비밀
 *   GET  /api/castle/secrets          내가 찾은 비밀 목록
 *   POST /api/castle/secrets/{key}    비밀 발견 기록 → 처음이면 201, 이미 찾았으면 200
 *
 * 역할: 성 지도 REST API: 문 목록(GET /api/castle), 비밀 발견(POST /api/castle/secrets/{key}).
 * 누가 부르나: 브라우저의 castle.js (10초마다 문 목록 갱신), room3d.js (대도서관 열람 제한 구역)
 * 누구를 부르나: CastleService → JSON (CastleView / Found)
 */
@RestController
@RequestMapping("/api/castle")
public class CastleApiController {

    private final CastleService castleService;

    public CastleApiController(CastleService castleService) {
        this.castleService = castleService;
    }

    @GetMapping
    public CastleService.CastleView view(@AuthenticationPrincipal LoginMember me) {
        return castleService.view(me.getId());
    }

    @GetMapping("/secrets")
    public List<CastleService.Found> secrets(@AuthenticationPrincipal LoginMember me) {
        return castleService.mySecrets(me.getId());
    }

    @PostMapping("/secrets/{key}")
    public ResponseEntity<CastleService.Found> discover(@PathVariable("key") String key,
                                                        @AuthenticationPrincipal LoginMember me) {
        CastleService.Found f = castleService.discover(me.getId(), key);
        return ResponseEntity.status(f.firstTime() ? 201 : 200).body(f);
    }
}
