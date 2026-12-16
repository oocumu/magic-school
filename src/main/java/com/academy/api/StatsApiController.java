package com.academy.api;

import com.academy.dto.ApiResponses.AggregationResult;
import com.academy.dto.ApiResponses.RankingEntry;
import com.academy.service.StatsQueryService;
import com.academy.stats.StatsAggregator;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 통계 API
 *   GET  /api/stats/rankings        최근 7일 랭킹
 *   POST /api/stats/aggregations    (관리자) 통계 가공 작업을 새로 하나 "생성" = 지금 즉시 재계산 → 201
 */
@RestController
@RequestMapping("/api/stats")
public class StatsApiController {

    private final StatsQueryService statsQueryService;
    private final StatsAggregator aggregator;

    public StatsApiController(StatsQueryService statsQueryService, StatsAggregator aggregator) {
        this.statsQueryService = statsQueryService;
        this.aggregator = aggregator;
    }

    @GetMapping("/rankings")
    public List<RankingEntry> rankings(@RequestParam(name = "limit", defaultValue = "10") int limit) {
        return statsQueryService.weeklyRanking(Math.max(1, Math.min(limit, 50)));
    }

    @PostMapping("/aggregations")
    @ResponseStatus(HttpStatus.CREATED)
    public AggregationResult aggregate() {
        return aggregator.aggregateAll();
    }
}
