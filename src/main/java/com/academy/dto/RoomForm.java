package com.academy.dto;

import com.academy.domain.RoomTheme;
import com.academy.domain.RoomVisibility;
import com.academy.domain.StudyRoom;
import jakarta.validation.constraints.*;

/**
 * 자습실 만들기/수정 폼. 화면 폼과 REST API(JSON) 양쪽에서 같이 쓴다.
 *
 * 역할: 자습실 만들기/수정 폼 값(제목, 소개, 테마, 정원, 공개 여부)과 검증 규칙.
 * 누가 부르나: RoomPageController(화면 폼), RoomApiController(JSON) 둘 다 사용
 * 누구를 부르나: RoomService.create()/update() 로 전달됨
 */
public class RoomForm {

    @NotBlank(message = "방 이름을 지어 주세요.")
    @Size(max = 40, message = "방 이름은 40자까지예요.")
    private String title;

    @Size(max = 200, message = "소개는 200자까지예요.")
    private String description;

    @NotNull(message = "테마를 골라 주세요.")
    private RoomTheme theme = RoomTheme.LIBRARY;

    @Min(value = 2, message = "최소 2명은 함께해야죠!")
    @Max(value = 12, message = "최대 12명까지 들어올 수 있어요.")
    private int maxMembers = 6;

    @NotNull(message = "공개 여부를 골라 주세요.")
    private RoomVisibility visibility = RoomVisibility.PUBLIC;

    public static RoomForm from(StudyRoom r) {
        RoomForm f = new RoomForm();
        f.title = r.getTitle();
        f.description = r.getDescription();
        f.theme = r.getTheme();
        f.maxMembers = r.getMaxMembers();
        f.visibility = r.getVisibility();
        return f;
    }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public RoomTheme getTheme() { return theme; }
    public void setTheme(RoomTheme theme) { this.theme = theme; }
    public int getMaxMembers() { return maxMembers; }
    public void setMaxMembers(int maxMembers) { this.maxMembers = maxMembers; }
    public RoomVisibility getVisibility() { return visibility; }
    public void setVisibility(RoomVisibility visibility) { this.visibility = visibility; }
}
