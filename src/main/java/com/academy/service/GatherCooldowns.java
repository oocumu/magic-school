package com.academy.service;

import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 채집 장소 쿨타임 (회원 + 장소 id 별). 서버 메모리에만 두고, 서버가 판정한다.
 * 서버를 다시 켜면 모두 다시 자라 있는 상태가 된다 (게임 요소라 괜찮음).
 *
 * 역할: 채집 장소 쿨타임(회원+장소별 다시 캘 수 있는 시각)을 서버 메모리에 보관.
 * 누가 부르나: AlchemyService.gather()/me()
 * 누구를 부르나: 없음 (ConcurrentHashMap)
 */
@Component
public class GatherCooldowns {

    /** memberId → (spotId → 다시 채집 가능한 시각 millis) */
    private final Map<Long, Map<String, Long>> readyAt = new ConcurrentHashMap<>();

    /** 남은 초 (0 이면 지금 채집 가능) */
    public int secondsLeft(Long memberId, String spotId, long nowMillis) {
        Long t = readyAt.getOrDefault(memberId, Map.of()).get(spotId);
        if (t == null || t <= nowMillis) return 0;
        return (int) Math.ceil((t - nowMillis) / 1000.0);
    }

    public void start(Long memberId, String spotId, int cooldownSec, long nowMillis) {
        readyAt.computeIfAbsent(memberId, k -> new ConcurrentHashMap<>()).put(spotId, nowMillis + cooldownSec * 1000L);
    }

    /** 아직 자라는 중인 장소들만 (spotId → 남은 초) */
    public Map<String, Integer> active(Long memberId, long nowMillis) {
        Map<String, Integer> out = new HashMap<>();
        readyAt.getOrDefault(memberId, Map.of()).forEach((spot, t) -> {
            if (t > nowMillis) out.put(spot, (int) Math.ceil((t - nowMillis) / 1000.0));
        });
        return out;
    }
}
