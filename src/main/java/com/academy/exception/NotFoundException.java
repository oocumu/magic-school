package com.academy.exception;

/**
 * 요청한 자원이 없을 때 → 404
 *
 * 역할: 찾는 자원(방, 회원, 파일 ...)이 없을 때 던지는 예외 → 404.
 * 누가 부르나: 서비스들이 throw (RoomService.get, MemberService.get, FileStorageService.load ...)
 * 누구를 부르나: 없음 → ApiExceptionHandler / PageExceptionHandler 가 404 로 바꿈
 */
public class NotFoundException extends RuntimeException {
    public NotFoundException(String message) { super(message); }
}
