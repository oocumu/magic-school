package com.academy.exception;

/**
 * 규칙 위반(정원 초과, 중복 아이디 등) → 400/409
 *
 * 역할: 규칙 위반(정원 초과, 중복 아이디, 재료 부족 등)을 알리는 예외. 상태 코드를 함께 담는다.
 * 누가 부르나: 서비스들이 throw (RoomService, MemberService, AlchemyService, SignupCodeService ...)
 * 누구를 부르나: 없음 → ApiExceptionHandler(JSON) 또는 PageExceptionHandler(400 화면)가 받아 처리
 */
public class BusinessException extends RuntimeException {
    private final int status;
    public BusinessException(String message) { this(400, message); }
    public BusinessException(int status, String message) { super(message); this.status = status; }
    public int getStatus() { return status; }
}
