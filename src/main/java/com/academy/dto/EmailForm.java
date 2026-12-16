package com.academy.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 이메일 바꾸기 폼.
 */
public class EmailForm {

    @NotBlank(message = "{valid.email.required}")
    @Email(message = "{valid.email.pattern}")
    @Size(max = 100, message = "{valid.email.pattern}")
    private String email;

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
}
