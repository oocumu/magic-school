package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** 회원(마법사). */
@Entity
@Table(name = "member")
public class Member {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 30)
    private String username;

    @Column(nullable = false)
    private String password;          // BCrypt 암호화된 값만 저장

    @Column(nullable = false, length = 20)
    private String nickname;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private House house;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Role role = Role.USER;

    @Column(length = 100)
    private String bio;

    private String avatarFileName;    // 업로드한 프로필 이미지(서버 저장 이름)

    @Embedded
    private AvatarLook look;          // 캐릭터 꾸미기

    @Column(nullable = false)
    private LocalDateTime createdAt;

    /** 물약 공방에서 번 골드 (새 회원은 20 골드로 시작) */
    @Column(nullable = false, columnDefinition = "integer default 0")
    private int coins;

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

    public void changeAvatar(String avatarFileName) { this.avatarFileName = avatarFileName; }
    public void promoteToAdmin() { this.role = Role.ADMIN; }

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
    public void addCoins(int amount) { this.coins = Math.max(0, this.coins + amount); }
}
