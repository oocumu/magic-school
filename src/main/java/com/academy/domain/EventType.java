package com.academy.domain;

/**
 * 통계 프로그램이 읽는 원본 로그의 종류.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: EventLogger 를 부르는 서비스들, StatsAggregator(switch)
 * 누구를 부르나: 없음
 */
public enum EventType { ENTER, LEAVE, FOCUS_START, FOCUS_END, CHEER, AWAY_START, AWAY_END }
