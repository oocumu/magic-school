package com.academy.dto;

import com.academy.domain.House;
import com.academy.domain.Member;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 내 정보 수정 폼
 *
 * 역할: 내 정보 수정 폼(닉네임, 기숙사, 소개) 값과 검증 규칙.
 * 누가 부르나: MyPageController(/me/edit, PUT /me) 가 폼 바인딩, templates/me/edit.html 과 연결
 * 누구를 부르나: MemberService.updateProfile() 로 전달됨
 */
public class ProfileForm {

    @NotBlank(message = "{valid.nickname.required}")
    @Size(min = 2, max = 12, message = "{valid.nickname.size}")
    private String nickname;

    @NotNull(message = "{valid.house.required}")
    private House house;

    @Size(max = 100, message = "한 줄 소개는 100자까지예요.")
    private String bio;

    public static ProfileForm from(Member m) {
        ProfileForm f = new ProfileForm();
        f.nickname = m.getNickname();
        f.house = m.getHouse();
        f.bio = m.getBio();
        return f;
    }

    public String getNickname() { return nickname; }
    public void setNickname(String nickname) { this.nickname = nickname; }
    public House getHouse() { return house; }
    public void setHouse(House house) { this.house = house; }
    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }
}
