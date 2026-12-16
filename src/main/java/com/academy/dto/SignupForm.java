package com.academy.dto;

import com.academy.domain.House;
import jakarta.validation.constraints.*;

/**
 * 회원가입 폼 (templates/auth/signup.html 과 연결). 검증 규칙을 어노테이션으로 선언.
 *
 * 역할: 회원가입 폼 값(추천 코드, 아이디, 이메일, 비밀번호, 닉네임, 기숙사, 동의)과 검증 규칙.
 * 누가 부르나: AuthController(POST /signup) 가 @Valid 로 바인딩
 * 누구를 부르나: MemberService.signup() 으로 전달, 오류 메시지는 messages*.properties 의 valid.* 키
 */
public class SignupForm {

    @NotBlank(message = "{valid.signupCode.required}")
    @Size(max = 16, message = "{valid.signupCode.required}")
    private String signupCode;           // 관리자가 발급한 추천 코드

    @NotBlank(message = "{valid.username.required}")
    @Pattern(regexp = "^[a-zA-Z0-9_]{4,20}$", message = "{valid.username.pattern}")
    private String username;

    @NotBlank(message = "{valid.email.required}")
    @Email(message = "{valid.email.pattern}")
    @Size(max = 100, message = "{valid.email.pattern}")
    private String email;                // 비밀번호를 잊었을 때 재설정 링크를 받을 메일

    @NotBlank(message = "{valid.password.required}")
    @Size(min = 8, max = 30, message = "{valid.password.size}")
    @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$", message = "{valid.password.pattern}")
    private String password;

    @NotBlank(message = "{valid.passwordConfirm.required}")
    private String passwordConfirm;

    @NotBlank(message = "{valid.nickname.required}")
    @Size(min = 2, max = 12, message = "{valid.nickname.size}")
    private String nickname;

    private House house;                 // 선택: "직접 고를래요" 일 때만 (희망 기숙사, 모자가 존중해 줌)

    private boolean letHatChoose = true; // 기본: 🎩 모자에게 맡길게요

    @AssertTrue(message = "{valid.agree}")
    private boolean agree;

    public boolean passwordsMatch() { return password != null && password.equals(passwordConfirm); }

    public String getSignupCode() { return signupCode; }
    public void setSignupCode(String signupCode) { this.signupCode = signupCode; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getPasswordConfirm() { return passwordConfirm; }
    public void setPasswordConfirm(String passwordConfirm) { this.passwordConfirm = passwordConfirm; }
    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public House getHouse() { return house; }
    public void setHouse(House house) { this.house = house; }
    public boolean isLetHatChoose() { return letHatChoose; }
    public void setLetHatChoose(boolean letHatChoose) { this.letHatChoose = letHatChoose; }
    /** 모자에게 맡기면 null, 직접 골랐으면 그 기숙사 */
    public House preferredHouse() { return letHatChoose ? null : house; }
    public boolean isAgree() { return agree; }
    public void setAgree(boolean agree) { this.agree = agree; }
}
