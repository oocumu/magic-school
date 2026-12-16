package com.academy.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * @Scheduled 작업(자동 퇴장, 통계 가공)을 켠다. 통계 배치 단독 실행 때는 끈다.
 *
 * 역할: @Scheduled 작업(10분 통계, 1분 자동 퇴장)을 켜는 스위치.
 * 누가 부르나: 스프링이 시작할 때 (academy.scheduling.enabled=false 면 꺼짐 → StatsBatchApplication)
 * 누구를 부르나: StatsScheduler.run(), PresenceService.sweepStaleVisits() 가 주기적으로 돌게 된다
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "academy.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig { }
