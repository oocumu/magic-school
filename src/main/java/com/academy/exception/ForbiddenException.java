package com.academy.exception;

/**
 * 권한이 없는 자원에 접근할 때 → 403
 */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) { super(message); }
}
