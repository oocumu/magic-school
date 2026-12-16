package com.academy.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * REST API(@RestController, /api/**) 에서 던져진 예외를 JSON 으로 바꿔 준다.
 * 화면 컨트롤러 예외는 PageExceptionHandler 가 처리한다.
 *
 * 역할: api 패키지(REST)에서 난 예외를 같은 JSON 모양(ErrorResponse)과 상태 코드로 바꾼다.
 * 누가 부르나: 스프링 MVC 가 api/* 컨트롤러에서 예외가 터지면 자동 호출
 * 누구를 부르나: ErrorResponse.of(), AlchemyService.CooldownException(429 + Retry-After)
 */
@RestControllerAdvice(basePackages = "com.academy.api")
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(NotFoundException.class)
    public ResponseEntity<ErrorResponse> notFound(NotFoundException e) {
        return build(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler(ForbiddenException.class)
    public ResponseEntity<ErrorResponse> forbidden(ForbiddenException e) {
        log.warn("권한 없는 접근: {}", e.getMessage());
        return build(HttpStatus.FORBIDDEN, e.getMessage());
    }

    /** 채집 쿨타임 → 429 Too Many Requests + Retry-After 헤더 + retryAfterSec (화면이 남은 초를 보여 준다) */
    @ExceptionHandler(com.academy.service.AlchemyService.CooldownException.class)
    public ResponseEntity<Map<String, Object>> cooldown(com.academy.service.AlchemyService.CooldownException e) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", 429);
        body.put("error", "Too Many Requests");
        body.put("message", e.getMessage());
        body.put("fieldErrors", Map.of());
        body.put("retryAfterSec", e.getRetryAfterSec());
        body.put("timestamp", LocalDateTime.now());
        return ResponseEntity.status(429).header("Retry-After", String.valueOf(e.getRetryAfterSec())).body(body);
    }

    /** JSON 본문이 비었거나 모양이 깨졌을 때 → 400 (500 이 나지 않게) */
    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> unreadable(org.springframework.http.converter.HttpMessageNotReadableException e) {
        return build(HttpStatus.BAD_REQUEST, "요청 내용을 읽을 수 없어요. JSON 형식을 확인해 주세요.");
    }

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ErrorResponse> business(BusinessException e) {
        return build(HttpStatus.valueOf(e.getStatus()), e.getMessage());
    }

    /** @Valid 검증 실패 → 400 + 어떤 칸이 왜 틀렸는지 */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> invalid(MethodArgumentNotValidException e) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError fe : e.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(fe.getField(), fe.getDefaultMessage());
        }
        ErrorResponse body = new ErrorResponse(400, "Bad Request", "입력값을 다시 확인해 주세요.", fields, LocalDateTime.now());
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> tooLarge(MaxUploadSizeExceededException e) {
        return build(HttpStatus.PAYLOAD_TOO_LARGE, "파일은 10MB 까지 올릴 수 있어요.");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> badArgument(IllegalArgumentException e) {
        return build(HttpStatus.BAD_REQUEST, e.getMessage());
    }

    /** 주소의 숫자 자리에 글자가 오는 등 형식 오류 → 400 */
    @ExceptionHandler({org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
            org.springframework.web.bind.MissingServletRequestParameterException.class})
    public ResponseEntity<ErrorResponse> badParam(Exception e) {
        return build(HttpStatus.BAD_REQUEST, "요청 값의 형식이 올바르지 않아요.");
    }

    /** 지원하지 않는 HTTP 메서드 → 405 */
    @ExceptionHandler(org.springframework.web.HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> methodNotAllowed(org.springframework.web.HttpRequestMethodNotSupportedException e) {
        return build(HttpStatus.METHOD_NOT_ALLOWED, "이 주소에서는 " + e.getMethod() + " 요청을 쓸 수 없어요.");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> unknown(Exception e) {
        log.error("처리하지 못한 오류", e);
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "마법이 잠시 엉켰어요. 잠시 후 다시 시도해 주세요.");
    }

    private ResponseEntity<ErrorResponse> build(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(ErrorResponse.of(status.value(), status.getReasonPhrase(), message));
    }
}
