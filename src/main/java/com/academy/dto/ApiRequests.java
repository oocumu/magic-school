package com.academy.dto;

import com.academy.domain.CheerType;
import com.academy.domain.TaskCategory;
import com.academy.domain.TaskStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * REST API 로 들어오는 JSON 요청 본문들
 *
 * 역할: REST API 로 들어오는 JSON 요청 본문 모음(record). @NotBlank 등으로 입력을 검증한다.
 * 누가 부르나: api/* 컨트롤러가 @Valid @RequestBody 로 받음 (브라우저의 room.js, alchemy.js, timetable.js 가 보냄)
 * 누구를 부르나: domain 의 enum(TaskCategory, CheerType, TaskStatus) 만 참조
 */
public final class ApiRequests {
    private ApiRequests() { }

    public record TaskCreate(
            @NotBlank(message = "하는 일을 적어 주세요.")
            @Size(max = 80, message = "80자까지 적을 수 있어요.") String content,
            TaskCategory category) { }

    public record TaskUpdate(
            @Size(max = 80, message = "80자까지 적을 수 있어요.") String content,
            TaskStatus status, TaskCategory category) { }

    public record CheerCreate(
            @NotNull(message = "응원 종류를 골라 주세요.") CheerType type,
            @Size(max = 50, message = "응원 메시지는 50자까지예요.") String message) { }

    public record FocusStart(
            @Size(max = 60, message = "60자까지 적을 수 있어요.") String label,
            TaskCategory category) { }

    /** 자리비움 켜기/끄기: AWAY 또는 ACTIVE */
    public record StatusUpdate(
            @NotNull(message = "상태를 보내 주세요.")
            @jakarta.validation.constraints.Pattern(regexp = "AWAY|ACTIVE", message = "AWAY 또는 ACTIVE 만 가능해요.") String status) { }

    /** 3D 방 위치 */
    public record PositionUpdate(
            @NotNull @jakarta.validation.constraints.DecimalMin("-50") @jakarta.validation.constraints.DecimalMax("50") Double x,
            @NotNull @jakarta.validation.constraints.DecimalMin("-50") @jakarta.validation.constraints.DecimalMax("50") Double z,
            @NotNull Double facing,
            Boolean sitting) { }

    /** 채팅 보내기 */
    public record ChatSend(
            @NotBlank(message = "할 말을 적어 주세요.")
            @Size(max = 200, message = "채팅은 200자까지예요.") String content) { }

    public record TimetableShare(
            java.time.LocalDate date,
            @Size(max = 80, message = "한마디는 80자까지예요.") String comment) { }

    public record InviteCreate(
            @Size(max = 60, message = "초대 한마디는 60자까지예요.") String message) { }

    public record FocusFinish(@NotNull String status) { }

    // ── 물약 공방 ──
    /** 채집: 장소 id 는 "종류#번호" (예: FOREST_MUSHROOM#3) */
    public record GatherRequest(
            @NotBlank(message = "채집 장소를 보내 주세요.")
            @jakarta.validation.constraints.Pattern(regexp = "[A-Z_]+#\\d{1,3}", message = "채집 장소 형식이 이상해요.") String spot) { }

    /** 물약 끓이기: 조합법 + 조리 점수(0~100, 가마솥 미니게임 결과) */
    public record BrewRequest(
            @NotBlank(message = "조합법을 골라 주세요.") String recipe,
            @NotNull(message = "조리 점수를 보내 주세요.")
            @jakarta.validation.constraints.Min(value = 0, message = "점수는 0 이상이에요.")
            @jakarta.validation.constraints.Max(value = 100, message = "점수는 100 이하예요.") Integer quality) { }

    /** 사고팔기: 아이템 + 개수 */
    public record TradeRequest(
            @NotBlank(message = "아이템을 골라 주세요.") String item,
            @NotNull(message = "개수를 적어 주세요.")
            @jakarta.validation.constraints.Min(value = 1, message = "1개 이상이어야 해요.")
            @jakarta.validation.constraints.Max(value = 999, message = "999개까지 가능해요.") Integer qty) { }
}
