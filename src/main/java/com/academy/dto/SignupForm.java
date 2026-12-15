package com.academy.dto;

import com.academy.domain.House;
import jakarta.validation.constraints.*;

/** 회원가입 폼 (templates/auth/signup.html 과 연결). 검증 규칙을 어노테이션으로 선언. */
public class SignupForm {

    @NotBlank(message = "{valid.username.required}")
    @Pattern(regexp = "^[a-zA-Z0-9_]{4,20}$", message = "{valid.username.pattern}")
    private String username;

    @NotBlank(message = "{valid.password.required}")
    @Size(min = 8, max = 30, message = "{valid.password.size}")
    @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$", message = "{valid.password.pattern}")
    private String password;

    @NotBlank(message = "{valid.passwordConfirm.required}")
    private String passwordConfirm;

    @NotBlank(message = "{valid.nickname.required}")
    @Size(min = 2, max = 12, message = "{valid.nickname.size}")
    private String nickname;

    @NotNull(message = "{valid.house.required}")
    private House house;

    @AssertTrue(message = "{valid.agree}")
    private boolean agree;

    public boolean passwordsMatch() { return password != null && password.equals(passwordConfirm); }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getPasswordConfirm() { return passwordConfirm; }
    public void setPasswordConfirm(String passwordConfirm) { this.passwordConfirm = passwordConfirm; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public House getHouse() { return house; }
    public void setHouse(House house) { this.house = house; }
    public boolean isAgree() { return agree; }
    public void setAgree(boolean agree) { this.agree = agree; }
}
