package com.academy.exception;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * REST API 가 실패했을 때 돌려주는 JSON 모양
 */
public record ErrorResponse(int status, String error, String message,
                            Map<String, String> fieldErrors, LocalDateTime timestamp) {
    public static ErrorResponse of(int status, String error, String message) {
        return new ErrorResponse(status, error, message, Map.of(), LocalDateTime.now());
    }
}
