package com.academy.domain;

/**
 * 역할: 집중 타이머 상태: RUNNING(흐르는 중) / DONE(끝남).
 * 누가 부르나: FocusSession, FocusService, FocusSessionRepository(쿼리)
 * 누구를 부르나: 없음
 */
public enum FocusStatus { RUNNING, DONE }
