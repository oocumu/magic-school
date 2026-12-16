package com.academy.exception;

/**
 * 권한이 없는 자원에 접근할 때 → 403
 *
 * 역할: 권한 없는 접근(남의 방 수정, 잠긴 방 입장 등)을 알리는 예외 → 403.
 * 누가 부르나: 서비스들이 throw (RoomService.getAccessible, TaskService, RoomFileService ...)
 * 누구를 부르나: 없음 → ApiExceptionHandler / PageExceptionHandler 가 403 으로 바꿈
 */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) { super(message); }
}
