package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 자습실(방).
 *
 * 역할: DB study_room 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: RoomService(주인), CastleService, PresenceService, 초기화 클래스들
 * 누구를 부르나: Member(방장), RoomTheme, RoomVisibility, House
 */
@Entity
@Table(name = "study_room")
public class StudyRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String title;

    @Column(length = 200)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private RoomTheme theme;

    @Column(nullable = false)
    private int maxMembers;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private RoomVisibility visibility = RoomVisibility.PUBLIC;

    /** 공용 방(대연회장): 모두가 들어올 수 있고 지울 수 없다 */
    private Boolean common = false;

    /** 기숙사 휴게실이면 그 기숙사 (대연회장·일반 방은 null). 그 기숙사 마법사만 들어올 수 있다 */
    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private House house;

    /** 성 안에 숨겨진 방이면 비밀 이름(CHAMBER, REQUIREMENT). 찾아낸 마법사만 들어올 수 있다 */
    @Column(length = 20)
    private String secret;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id")
    private Member owner;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    protected StudyRoom() { }

    public StudyRoom(String title, String description, RoomTheme theme, int maxMembers, Member owner) {
        this(title, description, theme, maxMembers, RoomVisibility.PUBLIC, owner);
    }

    public StudyRoom(String title, String description, RoomTheme theme, int maxMembers,
                     RoomVisibility visibility, Member owner) {
        this.visibility = visibility == null ? RoomVisibility.PUBLIC : visibility;
        this.title = title;
        this.description = description;
        this.theme = theme;
        this.maxMembers = maxMembers;
        this.owner = owner;
        this.createdAt = LocalDateTime.now();
    }

    public void update(String title, String description, RoomTheme theme, int maxMembers, RoomVisibility visibility) {
        if (visibility != null) this.visibility = visibility;
        this.title = title;
        this.description = description;
        this.theme = theme;
        this.maxMembers = maxMembers;
    }

    public boolean isOwnedBy(Long memberId) { return owner.getId().equals(memberId); }
    public boolean isPrivate() { return visibility == RoomVisibility.PRIVATE; }
    public boolean isCommon() { return Boolean.TRUE.equals(common); }

    public static StudyRoom common(String title, String description, int maxMembers, Member owner) {
        StudyRoom r = new StudyRoom(title, description, RoomTheme.GREAT_HALL, maxMembers, owner);
        r.common = true;
        return r;
    }

    /** 노크턴 대도서관: 누구나 들어와 공부하는 두 번째 공용 방 (수정/삭제 불가) */
    public static StudyRoom grandLibrary(Member owner) {
        StudyRoom r = new StudyRoom("📚 노크턴 대도서관",
                "높은 책장과 초록 갓 램프가 늘어선 2층짜리 도서관. 조용히 책장을 넘기며 함께 공부해요. (열람 제한 구역은 출입 금지!)",
                RoomTheme.GRAND_LIBRARY, 60, owner);
        r.common = true;
        return r;
    }

    /** 대연회장인가? (공용 방 중 테마가 대연회장) */
    public boolean isGreatHall() { return isCommon() && theme == RoomTheme.GREAT_HALL; }
    /** 대도서관인가? */
    public boolean isGrandLibrary() { return isCommon() && theme == RoomTheme.GRAND_LIBRARY; }

    /** 기숙사 휴게실 (공용 방이라 수정/삭제 불가) */
    public static StudyRoom houseCommon(House house, Member owner) {
        StudyRoom r = new StudyRoom(house.getCrest() + " " + house.getLoungeName(),
                house.getLabel() + " 마법사만 들어올 수 있는 휴게실. " + house.getLounge() + "에서 모여 이야기 나눠요.",
                house.getTheme(), 60, owner);
        r.common = true;
        r.house = house;
        return r;
    }

    /** 숨겨진 방 (비밀의 방·필요의 방). 목록에는 안 나오고, 찾아낸 뒤에만 들어갈 수 있다 */
    public static StudyRoom secretRoom(CastleSecret secret, String title, String description, RoomTheme theme, Member owner) {
        StudyRoom r = new StudyRoom(title, description, theme, 30, owner);
        r.common = true;
        r.secret = secret.name();
        return r;
    }

    public boolean isSecret() { return secret != null; }
    public String getSecret() { return secret; }

    public boolean isHouseLounge() { return house != null; }
    public House getHouse() { return house; }

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public RoomTheme getTheme() { return theme; }
    public int getMaxMembers() { return maxMembers; }
    public RoomVisibility getVisibility() { return visibility == null ? RoomVisibility.PUBLIC : visibility; }
    public Member getOwner() { return owner; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
