package com.academy.stats;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

/**
 * 웹 서버가 켜져 있는 동안 10분마다 어제~오늘 통계를 다시 가공한다.
 *
 * 역할: 웹 서버가 켜져 있는 동안 10분마다(어제~오늘) 통계를 다시 가공한다.
 * 누가 부르나: 스프링 스케줄러(@Scheduled, SchedulingConfig 가 켜 줌)
 * 누구를 부르나: StatsAggregator.aggregate(어제, 오늘)
 */
@Component
@ConditionalOnProperty(name = "academy.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class StatsScheduler {

    private final StatsAggregator aggregator;

    public StatsScheduler(StatsAggregator aggregator) { this.aggregator = aggregator; }

    @Scheduled(fixedDelayString = "${academy.stats.interval-ms:600000}", initialDelay = 60_000)
    public void run() {
        LocalDate today = LocalDate.now();
        aggregator.aggregate(today.minusDays(1), today);
    }
}
