package com.academy.service;

import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 도배 방지: 한 사람이 10초 안에 5번까지만 말할 수 있다.
 * 회원별로 최근에 말한 시각을 큐에 담아 두고, 10초가 지난 것은 버리는 "슬라이딩 윈도우" 방식.
 *
 * 역할: 채팅 도배 방지: 한 사람당 10초에 5번까지 (메모리 슬라이딩 윈도우).
 * 누가 부르나: ChatService.send()
 * 누구를 부르나: 없음 (메모리 Map 만 사용)
 */
@Component
public class ChatFloodGuard {

    static final int LIMIT = 5;
    static final long WINDOW_MILLIS = 10_000;

    private final Map<Long, Deque<Long>> history = new ConcurrentHashMap<>();

    /** 지금 말해도 되면 true (그리고 기록), 너무 빠르면 false */
    public boolean tryAcquire(Long memberId) {
        return tryAcquire(memberId, System.currentTimeMillis());
    }

    boolean tryAcquire(Long memberId, long nowMillis) {
        Deque<Long> q = history.computeIfAbsent(memberId, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && nowMillis - q.peekFirst() >= WINDOW_MILLIS) q.pollFirst();
            if (q.size() >= LIMIT) return false;
            q.addLast(nowMillis);
            return true;
        }
    }
}
