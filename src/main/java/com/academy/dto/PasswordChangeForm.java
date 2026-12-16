package com.academy.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 비밀번호 바꾸기 / 재설정 폼 (지금 비밀번호, 새 비밀번호, 새 비밀번호 확인).
 *
 * 역할: 새 비밀번호 규칙(가입과 같음: 8~30자, 영문+숫자) 검증. 재설정 링크 화면에서는 currentPassword 대신 token 을 쓴다.
 * 누가 부르나: AccountController(POST /me/password), PasswordResetController(POST /password/reset)
 * 누구를 부르나: AccountService.changePassword, PasswordResetService.reset 로 전달
 */
public class PasswordChangeForm {

    private String currentPassword;      // 마이페이지에서 바꿀 때만 (재설정 링크에서는 비어 있음)
    private String token;                // 재설정 링크에서만

    @NotBlank(message = "{valid.password.required}")
    @Size(min = 8, max = 30, message = "{valid.password.size}")
    @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$", message = "{valid.password.pattern}")
    private String newPassword;

    @NotBlank(message = "{valid.passwordConfirm.required}")
    private String newPasswordConfirm;

    public boolean passwordsMatch() { return newPassword != null && newPassword.equals(newPasswordConfirm); }

    public String getCurrentPassword() { return currentPassword; }
    public void setCurrentPassword(String currentPassword) { this.currentPassword = currentPassword; }
    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public String getNewPassword() { return newPassword; }
    public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
    public String getNewPasswordConfirm() { return newPasswordConfirm; }
    public void setNewPasswordConfirm(String newPasswordConfirm) { this.newPasswordConfirm = newPasswordConfirm; }
}
