package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 초대장으로 방에 "등록된" 회원. 비공개 방 출입 권한.
 *
 * 역할: DB room_member 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: InviteService(등록), RoomService(canAccess 확인)
 * 누구를 부르나: StudyRoom, Member
 */
@Entity
@Table(name = "room_member", uniqueConstraints = @UniqueConstraint(columnNames = {"room_id", "member_id"}))
public class RoomMember {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id")
    private StudyRoom room;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Column(nullable = false)
    private LocalDateTime joinedAt;

    protected RoomMember() { }

    public RoomMember(StudyRoom room, Member member) {
        this.room = room;
        this.member = member;
        this.joinedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public StudyRoom getRoom() { return room; }
    public Member getMember() { return member; }
    public LocalDateTime getJoinedAt() { return joinedAt; }
}
