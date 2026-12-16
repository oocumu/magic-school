package com.academy.exception;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * REST API 가 실패했을 때 돌려주는 JSON 모양
 *
 * 역할: REST API 실패 응답 JSON 모양: status, error, message, fieldErrors, timestamp.
 * 누가 부르나: ApiExceptionHandler 가 만들어 돌려줌 → 브라우저의 common.js api() 가 message 를 토스트로 표시
 * 누구를 부르나: 없음 (record)
 */
public record ErrorResponse(int status, String error, String message,
                            Map<String, String> fieldErrors, LocalDateTime timestamp) {
    public static ErrorResponse of(int status, String error, String message) {
        return new ErrorResponse(status, error, message, Map.of(), LocalDateTime.now());
    }
}
