package com.academy.domain;

/**
 * 채팅 종류: TALK = 사람이 한 말, SYSTEM = 입장/퇴장 같은 자동 알림
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: ChatMessage
 * 누구를 부르나: 없음
 */
public enum ChatType { TALK, SYSTEM }
