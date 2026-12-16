package com.academy.dto;

import com.academy.domain.*;

import java.time.LocalDateTime;

/**
 * REST API 가 돌려주는 JSON 모양들 (엔티티를 그대로 내보내지 않기 위한 DTO)
 *
 * 역할: REST API 가 돌려주는 JSON 모양 모음(record). 엔티티를 그대로 내보내지 않기 위한 DTO.
 * 누가 부르나: api/* 컨트롤러와 서비스가 XxxResponse.of(엔티티) 로 만듦 → JS 가 받아 화면에 그림
 * 누구를 부르나: domain 엔티티(Member, StudyRoom, ChatMessage, FocusSession ...)에서 값만 꺼내 복사
 */
public final class ApiResponses {
    private ApiResponses() { }

    /** 캐릭터 모습 (robeColor 가 비어 있으면 기숙사 색). house·wand 는 wizard.js 가 교복 색·손에 든 지팡이를 그릴 때 씀 (없으면 null) */
    public record LookResponse(String hat, String hatColor, String robeColor, String hair, String hairColor,
                               String skin, String eyes, String accessory, boolean sparkle, boolean blush,
                               String house, OnboardingDtos.WandView wand) {
        public static LookResponse of(Member m) {
            AvatarLook l = m.getLook();
            House h = m.getHouse();
            return new LookResponse(l.getHat(), l.getHatColor(),
                    l.getRobeColor() != null ? l.getRobeColor() : h != null ? h.getColor() : null,
                    l.getHair(), l.getHairColor(), l.getSkin(), l.getEyes(), l.getAccessory(),
                    l.getSparkle(), l.getBlush(),
                    h == null ? null : h.name(), OnboardingDtos.WandView.of(m.getWand()));
        }
    }

    public record MemberSummary(Long id, String nickname, String house, String houseColor, boolean hasAvatar,
                                LookResponse look) {
        public static MemberSummary of(Member m) {
            House h = m.getHouse();      // 배정 전이면 null
            return new MemberSummary(m.getId(), m.getNickname(), h == null ? null : h.name(),
                    h == null ? null : h.getColor(), m.getAvatarFileName() != null, LookResponse.of(m));
        }
    }

    public record RoomResponse(Long id, String title, String description, String theme, String themeLabel,
                               int maxMembers, long currentMembers, MemberSummary owner, LocalDateTime createdAt,
                               String visibility, boolean common, String house, String houseLabel) {
        public static RoomResponse of(StudyRoom r, long current) {
            return new RoomResponse(r.getId(), r.getTitle(), r.getDescription(), r.getTheme().name(),
                    r.getTheme().getLabel(), r.getMaxMembers(), current, MemberSummary.of(r.getOwner()), r.getCreatedAt(),
                    r.getVisibility().name(), r.isCommon(),
                    r.getHouse() == null ? null : r.getHouse().name(),
                    r.getHouse() == null ? null : r.getHouse().getLabel());
        }
    }

    /** 방에 지금 있는 사람 한 명 + 집중 중인지 */
    public record PresenceResponse(MemberSummary member, LocalDateTime enteredAt,
                                   boolean focusing, LocalDateTime focusStartedAt, String focusLabel,
                                   String focusCategory, boolean away) { }

    /** 3D 방 안의 위치 (메모리에만 보관) */
    public record PositionResponse(Long memberId, double x, double z, double facing, boolean sitting) { }

    /** 채팅 한 줄. SYSTEM 메시지는 member 가 null */
    public record ChatResponse(Long id, String type, MemberSummary member, String content, LocalDateTime createdAt) {
        public static ChatResponse of(ChatMessage c) {
            return new ChatResponse(c.getId(), c.getType().name(),
                    c.getMember() == null ? null : MemberSummary.of(c.getMember()), c.getContent(), c.getCreatedAt());
        }
    }

    public record TaskResponse(Long id, MemberSummary member, String content, String status,
                               int cheerCount, LocalDateTime createdAt, String category) {
        public static TaskResponse of(TaskPost t) {
            return new TaskResponse(t.getId(), MemberSummary.of(t.getMember()), t.getContent(),
                    t.getStatus().name(), t.getCheerCount(), t.getCreatedAt(), t.getCategory().name());
        }
    }

    public record CheerResponse(Long id, String senderNickname, String type, String emoji,
                                String message, LocalDateTime createdAt) {
        public static CheerResponse of(Cheer c) {
            return new CheerResponse(c.getId(), c.getSender().getNickname(), c.getType().name(),
                    c.getType().getEmoji(), c.getMessage(), c.getCreatedAt());
        }
    }

    public record FocusResponse(Long id, Long roomId, String label, String status,
                                LocalDateTime startedAt, LocalDateTime endedAt, long focusSeconds, String category) {
        public static FocusResponse of(FocusSession f) {
            return new FocusResponse(f.getId(), f.getRoom().getId(), f.getLabel(), f.getStatus().name(),
                    f.getStartedAt(), f.getEndedAt(), f.getFocusSeconds(), f.getCategory().name());
        }
    }

    public record FileResponse(Long id, String originalName, long size, String contentType,
                               Long uploaderId, String uploader, int downloadCount, LocalDateTime uploadedAt, String downloadUrl) {
        public static FileResponse of(RoomFile f) {
            return new FileResponse(f.getId(), f.getOriginalName(), f.getSize(), f.getContentType(),
                    f.getUploader().getId(), f.getUploader().getNickname(), f.getDownloadCount(), f.getUploadedAt(), "/api/files/" + f.getId());
        }
    }

    public record DailyStatResponse(String date, long focusSeconds, int focusCount, long staySeconds,
                                    int focusRate, int peakHour, int cheersReceived, int streakDays) {
        public static DailyStatResponse of(DailyStat d) {
            return new DailyStatResponse(d.getStatDate().toString(), d.getFocusSeconds(), d.getFocusCount(),
                    d.getStaySeconds(), d.getFocusRate(), d.getPeakHour(), d.getCheersReceived(), d.getStreakDays());
        }
    }

    public record RankingEntry(int rank, MemberSummary member, long focusSeconds) { }

    public record AggregationResult(String from, String to, int dailyStats, int hourlyStats,
                                    int alchemyStats, int newBadges, long elapsedMillis) { }

    /** 10분 단위 하루 표 (144칸) */
    public record TimetableResponse(String date, String slots, long focusSeconds, java.util.Map<String, Long> byCategory) { }

    public record SharedTimetableResponse(String code, String url, MemberSummary member, String date, String slots,
                                          long focusSeconds, String comment, int cheerCount, LocalDateTime createdAt) {
        public static SharedTimetableResponse of(SharedTimetable s) {
            return new SharedTimetableResponse(s.getCode(), "/timetables/" + s.getCode(), MemberSummary.of(s.getMember()),
                    s.getStatDate().toString(), s.getSlots(), s.getFocusSeconds(), s.getComment(), s.getCheerCount(), s.getCreatedAt());
        }
    }

    public record InviteResponse(String code, String url, Long roomId, String roomTitle, String inviter,
                                 String message, LocalDateTime expiresAt, int useCount) {
        public static InviteResponse of(RoomInvite i) {
            return new InviteResponse(i.getCode(), "/invites/" + i.getCode(), i.getRoom().getId(), i.getRoom().getTitle(),
                    i.getInviter().getNickname(), i.getMessage(), i.getExpiresAt(), i.getUseCount());
        }
    }
}
