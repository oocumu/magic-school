package com.academy.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** 채팅 도배 방지: 10초에 5번까지만 */
class ChatFloodGuardTest {

    @Test
    void 열초에_다섯번까지만_허용하고_시간이_지나면_다시_허용한다() {
        ChatFloodGuard guard = new ChatFloodGuard();
        long t = 1_000_000L;
        for (int i = 0; i < ChatFloodGuard.LIMIT; i++) {
            assertTrue(guard.tryAcquire(1L, t + i * 100L), (i + 1) + "번째는 허용");
        }
        assertFalse(guard.tryAcquire(1L, t + 600L), "6번째는 막힘");
        assertTrue(guard.tryAcquire(2L, t + 600L), "다른 회원은 따로 센다");
        assertTrue(guard.tryAcquire(1L, t + ChatFloodGuard.WINDOW_MILLIS + 1), "10초 지나면 다시 허용");
    }
}
