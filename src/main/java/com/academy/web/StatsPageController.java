package com.academy.web;

import com.academy.dto.ApiResponses.RoomResponse;
import com.academy.service.RoomService;
import com.academy.service.StatsQueryService;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 통계 화면: 랭킹, 기숙사 컵, 물약 경제, 방별 시간대 히트맵
 *
 * 역할: 통계 화면(/stats): 주간 랭킹, 기숙사 컵, 물약 경제, 방별 시간대 히트맵.
 * 누가 부르나: 브라우저(누구나)
 * 누구를 부르나: StatsQueryService, RoomService → templates/stats/index.html
 */
@Controller
public class StatsPageController {

    private final StatsQueryService statsQueryService;
    private final RoomService roomService;

    public StatsPageController(StatsQueryService statsQueryService, RoomService roomService) {
        this.statsQueryService = statsQueryService;
        this.roomService = roomService;
    }

    @GetMapping("/stats")
    public String stats(Model model) {
        model.addAttribute("ranking", statsQueryService.weeklyRanking(10));
        var cup = statsQueryService.houseCup();
        model.addAttribute("houseCup", cup);
        model.addAttribute("houseCupMax", Math.max(1, cup.values().stream().mapToLong(Long::longValue).max().orElse(1)));
        Map<RoomResponse, int[]> heatmaps = new LinkedHashMap<>();
        for (RoomResponse r : roomService.list(null, null)) heatmaps.put(r, statsQueryService.roomHeatmapLevels(r.id(), 14));
        model.addAttribute("heatmaps", heatmaps);
        model.addAttribute("economy", statsQueryService.economy(7, 5));
        return "stats/index";
    }
}
