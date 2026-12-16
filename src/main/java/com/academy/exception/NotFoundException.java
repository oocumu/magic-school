package com.academy.exception;

/**
 * 요청한 자원이 없을 때 → 404
 */
public class NotFoundException extends RuntimeException {
    public NotFoundException(String message) { super(message); }
}
