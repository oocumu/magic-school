package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 방 초대장. 링크(/invites/{code})를 받은 사람은 비공개 방에도 들어올 수 있게 된다.
 *
 * 역할: DB room_invite 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: InviteService
 * 누구를 부르나: StudyRoom, Member(초대한 사람)
 */
@Entity
@Table(name = "room_invite")
public class RoomInvite {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 16)
    private String code;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private StudyRoom room;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member inviter;

    @Column(length = 60)
    private String message;          // 초대장에 적는 한마디

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime expiresAt;

    @Column(nullable = false)
    private int useCount;

    private Boolean revoked = false;

    protected RoomInvite() { }

    public RoomInvite(String code, StudyRoom room, Member inviter, String message, int validDays) {
        this.code = code;
        this.room = room;
        this.inviter = inviter;
        this.message = message;
        this.createdAt = LocalDateTime.now();
        this.expiresAt = createdAt.plusDays(validDays);
    }

    public boolean isUsable() { return !Boolean.TRUE.equals(revoked) && LocalDateTime.now().isBefore(expiresAt); }
    public void use() { this.useCount++; }
    public void revoke() { this.revoked = true; }

    public Long getId() { return id; }
    public String getCode() { return code; }
    public StudyRoom getRoom() { return room; }
    public Member getInviter() { return inviter; }
    public String getMessage() { return message; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getExpiresAt() { return expiresAt; }
    public int getUseCount() { return useCount; }
    public boolean isRevoked() { return Boolean.TRUE.equals(revoked); }
}
