package com.academy.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * @Scheduled 작업(자동 퇴장, 통계 가공)을 켠다. 통계 배치 단독 실행 때는 끈다.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "academy.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig { }
