package com.academy.exception;

/**
 * 규칙 위반(정원 초과, 중복 아이디 등) → 400/409
 */
public class BusinessException extends RuntimeException {
    private final int status;
    public BusinessException(String message) { this(400, message); }
    public BusinessException(int status, String message) { super(message); this.status = status; }
    public int getStatus() { return status; }
}
