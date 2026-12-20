package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 회원(마법사).
 *
 *
 * 기숙사(house)는 비어 있을 수 있다(null = 아직 말하는 모자에게 배정 전). 새 입학생은
 * onboardingStep 이 CHARACTER → SORTING → WAND → null(끝) 순서로 진행된다.
 */
@Entity
@Table(name = "member")
public class Member {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String username;

    @Column(nullable = false)
    private String password;           // BCrypt 암호화된 값만 저장

    @Column(nullable = false, length = 20)
    private String nickname;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private House house;               // null = 아직 기숙사 배정 전 (SchemaUpgrader 가 옛 DB 의 NOT NULL 을 풀어 줌)

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private House preferredHouse;     // 가입 때 "직접 고를래요" 로 고른 기숙사 (모자가 존중해 줌)

    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private OnboardingStep onboardingStep;    // 입학 준비 단계 (null = 다 끝남 / 예전 회원)

    @Embedded
    private Wand wand;                 // 부엉이 소포로 받은 지팡이 (null = 아직)

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Role role = Role.USER;

    @Column(length = 100)
    private String bio;

    private String avatarFileName;     // 업로드한 프로필 이미지(서버 저장 이름)

    @Embedded
    private AvatarLook look;           // 캐릭터 꾸미기

    @Column(nullable = false)
    private LocalDateTime createdAt;

    /** 물약 공방에서 번 골드 (새 회원은 20 골드로 시작) */
    @Column(nullable = false, columnDefinition = "integer default 0")
    private int coins;

    @Column(length = 16)
    private String signupCode;         // 가입할 때 쓴 추천 코드 (관리자 확인용)

    // 계정 관리
    @Column(length = 100)
    private String email;              // 비밀번호 재설정 메일 주소 (옛 회원은 비어 있을 수 있음, 중복 검사는 서비스에서)

    /** 임시 비밀번호로 바뀐 상태면 true → 로그인 후 비밀번호 변경 화면으로 강제 이동 */
    @Column(columnDefinition = "boolean default false")
    private Boolean mustChangePassword = false;

    private LocalDateTime passwordChangedAt;    // 마지막으로 비밀번호를 바꾼 시각

    private LocalDateTime withdrawnAt;          // 탈퇴한 시각 (null = 활동 중)

    protected Member() { }

    public Member(String username, String password, String nickname, House house) {
        this.username = username;
        this.password = password;
        this.nickname = nickname;
        this.house = house;
        this.createdAt = LocalDateTime.now();
        this.coins = 20;
    }

    public void updateProfile(String nickname, House house, String bio) {
        this.nickname = nickname;
        this.house = house;
        this.bio = bio;
    }

    public void changeLook(AvatarLook look) { this.look = look; }

    // 입학 준비(온보딩)
    /** 새 입학생: 기숙사 없이 시작, 고른 기숙사는 희망으로만 기억 → 캐릭터 만들기부터 */
    public void startOnboarding(House preferred) {
        this.house = null;
        this.preferredHouse = preferred;
        this.onboardingStep = OnboardingStep.CHARACTER;
    }
    /** 말하는 모자가 기숙사를 정했다 → 다음은 지팡이 */
    public void assignHouse(House house) {
        this.house = house;
        this.onboardingStep = OnboardingStep.WAND;
    }
    /** 지팡이 저장 (입학 준비 중이었다면 여기서 끝) */
    public void chooseWand(Wand wand) {
        this.wand = wand;
        if (this.onboardingStep == OnboardingStep.WAND) this.onboardingStep = null;
    }
    public void moveOnboardingTo(OnboardingStep step) { this.onboardingStep = step; }
    /** 지금 해야 할 입학 준비 단계 (없으면 null). 기숙사가 비어 있으면 최소한 배정부터 */
    public OnboardingStep currentOnboardingStep() {
        if (onboardingStep != null) return onboardingStep;
        return house == null ? OnboardingStep.SORTING : null;
    }
    public House getPreferredHouse() { return preferredHouse; }
    public OnboardingStep getOnboardingStep() { return onboardingStep; }
    /** 지팡이 (값이 덜 차 있으면 null) */
    public Wand getWand() { return wand != null && wand.isComplete() ? wand : null; }

    public void changeAvatar(String avatarFileName) { this.avatarFileName = avatarFileName; }
    public void promoteToAdmin() { this.role = Role.ADMIN; }
    public boolean isAdmin() { return role == Role.ADMIN; }
    public String getSignupCode() { return signupCode; }
    public void setSignupCode(String signupCode) { this.signupCode = signupCode; }

    public String getEmail() { return email; }
    public void changeEmail(String email) { this.email = email; }
    public boolean isMustChangePassword() { return Boolean.TRUE.equals(mustChangePassword); }
    public LocalDateTime getPasswordChangedAt() { return passwordChangedAt; }

    /** 본인이 새 비밀번호로 바꿈 (BCrypt 값) → 강제 변경 표시 해제 */
    public void changePassword(String encoded) {
        this.password = encoded;
        this.mustChangePassword = false;
        this.passwordChangedAt = LocalDateTime.now();
    }

    /** 관리자가 임시 비밀번호를 발급 (BCrypt 값) → 다음 로그인 때 바꾸게 표시 */
    public void resetToTemporaryPassword(String encoded) {
        this.password = encoded;
        this.mustChangePassword = true;
        this.passwordChangedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public String getPassword() { return password; }
    public String getNickname() { return nickname; }
    public House getHouse() { return house; }
    public Role getRole() { return role; }
    public String getBio() { return bio; }
    public String getAvatarFileName() { return avatarFileName; }
    public AvatarLook getLook() { return look == null ? new AvatarLook() : look; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public int getCoins() { return coins; }

    /** 골드를 더하거나(+) 뺀다(-). 모자라면 BusinessException 은 서비스에서 먼저 검사한다. */
    /** 탈퇴: 기록(통계·채팅)은 남기되 누구인지 알 수 없게 개인 정보를 지운다. 다시 로그인할 수 없다 */
    public void withdraw(String randomEncodedPassword) {
        this.username = "left_" + id;
        this.nickname = "떠난 마법사";
        this.password = randomEncodedPassword;
        this.email = null;
        this.bio = null;
        this.avatarFileName = null;
        this.mustChangePassword = false;
        this.withdrawnAt = LocalDateTime.now();
    }

    public boolean isWithdrawn() { return withdrawnAt != null; }
    public LocalDateTime getWithdrawnAt() { return withdrawnAt; }

    public void addCoins(int amount) { this.coins = Math.max(0, this.coins + amount); }
}
