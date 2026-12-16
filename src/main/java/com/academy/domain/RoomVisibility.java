package com.academy.domain;

/**
 * 공개 방은 목록에 보이고, 비공개 방은 초대장으로만 들어올 수 있다.
 *
 * 역할: 정해진 값 목록(enum). DB 에는 상수 이름이 문자열로 저장된다.
 * 누가 부르나: StudyRoom, RoomForm, RoomService.list(비공개 방 숨기기)
 * 누구를 부르나: 없음
 */
public enum RoomVisibility { PUBLIC, PRIVATE }
