package com.academy.api;

import com.academy.dto.ApiRequests.BrewRequest;
import com.academy.dto.ApiRequests.GatherRequest;
import com.academy.dto.ApiRequests.TradeRequest;
import com.academy.security.LoginMember;
import com.academy.service.AlchemyService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * 물약 공방 API (로그인 필요). 컨트롤러는 요청 검증(@Valid)과 위임만 하고, 규칙은 AlchemyService 에 있다.
 *   GET  /api/alchemy/me       골드 · 가방 · 조합법 · 채집 쿨타임
 *   POST /api/alchemy/gather   {spot:"FOREST_MUSHROOM#3"} → 200 / 429(아직 자라는 중, retryAfterSec) / 400
 *   POST /api/alchemy/brew     {recipe, quality} → 물약 (재료 모자라면 400, 품질 20 미만은 실패한 물약)
 *   POST /api/alchemy/sell     {item, qty} → 골드
 *   GET  /api/alchemy/shop     상점에서 파는 물건
 *   POST /api/alchemy/buy      {item, qty} → 골드 (모자라면 400)
 * 오류는 모두 ApiExceptionHandler 가 같은 JSON 모양(status, error, message, fieldErrors)으로 바꾼다.
 *
 * 역할: 물약 공방 REST API(/api/alchemy/*): 요청 검증 후 AlchemyService 에 넘기기만 한다.
 * 누가 부르나: 브라우저의 alchemy.js (성 화면에서 채집 장소·가마솥·상점을 누를 때)
 * 누구를 부르나: AlchemyService → JSON 응답 (오류는 ApiExceptionHandler)
 */
@RestController
@RequestMapping("/api/alchemy")
public class AlchemyApiController {

    private final AlchemyService alchemyService;

    public AlchemyApiController(AlchemyService alchemyService) {
        this.alchemyService = alchemyService;
    }

    @GetMapping("/me")
    public AlchemyService.MeView me(@AuthenticationPrincipal LoginMember me) {
        return alchemyService.me(me.getId());
    }

    @PostMapping("/gather")
    public AlchemyService.GatherResult gather(@Valid @RequestBody GatherRequest req, @AuthenticationPrincipal LoginMember me) {
        return alchemyService.gather(me.getId(), req.spot());
    }

    @PostMapping("/brew")
    public AlchemyService.BrewResult brew(@Valid @RequestBody BrewRequest req, @AuthenticationPrincipal LoginMember me) {
        return alchemyService.brew(me.getId(), req.recipe(), req.quality());
    }

    @PostMapping("/sell")
    public AlchemyService.SellResult sell(@Valid @RequestBody TradeRequest req, @AuthenticationPrincipal LoginMember me) {
        return alchemyService.sell(me.getId(), req.item(), req.qty());
    }

    @GetMapping("/shop")
    public AlchemyService.ShopView shop() {
        return alchemyService.shop();
    }

    @PostMapping("/buy")
    public AlchemyService.BuyResult buy(@Valid @RequestBody TradeRequest req, @AuthenticationPrincipal LoginMember me) {
        return alchemyService.buy(me.getId(), req.item(), req.qty());
    }
}
