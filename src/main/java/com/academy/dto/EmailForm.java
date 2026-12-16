package com.academy.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 이메일 바꾸기 폼.
 *
 * 역할: 내 정보 관리 화면의 이메일 입력값과 검증 규칙.
 * 누가 부르나: AccountController(POST /me/email)
 * 누구를 부르나: AccountService.changeEmail 로 전달
 */
public class EmailForm {

    @NotBlank(message = "{valid.email.required}")
    @Email(message = "{valid.email.pattern}")
    @Size(max = 100, message = "{valid.email.pattern}")
    private String email;

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
}
