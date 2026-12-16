package com.academy.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * 화면(HTML) 컨트롤러에서 난 예외 → templates/error/*.html 페이지로 안내
 *
 * 역할: web 패키지(화면)에서 난 예외를 templates/error/400·403·404.html 화면으로 보여 준다.
 * 누가 부르나: 스프링 MVC 가 web/* 컨트롤러에서 예외가 터지면 자동 호출
 * 누구를 부르나: templates/error/*.html (model 의 message 를 화면에 표시)
 */
@ControllerAdvice(basePackages = "com.academy.web")
public class PageExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(PageExceptionHandler.class);

    @ExceptionHandler(NotFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public String notFound(NotFoundException e, Model model) {
        model.addAttribute("message", e.getMessage());
        return "error/404";
    }

    @ExceptionHandler(ForbiddenException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public String forbidden(ForbiddenException e, Model model) {
        log.warn("권한 없는 화면 접근: {}", e.getMessage());
        model.addAttribute("message", e.getMessage());
        return "error/403";
    }

    @ExceptionHandler(BusinessException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public String business(BusinessException e, Model model) {
        model.addAttribute("message", e.getMessage());
        return "error/400";
    }
}
