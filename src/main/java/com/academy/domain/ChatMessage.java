package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 자습실 채팅 한 줄. SYSTEM 메시지는 member 가 없다.
 *
 * 역할: DB chat_message 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: ChatService(저장·조회), CommonRoomInitializer·DemoDataInitializer(환영 메시지)
 * 누구를 부르나: StudyRoom, Member, ChatType
 */
@Entity
@Table(name = "chat_message", indexes = @Index(name = "idx_chat_room", columnList = "room_id, id"))
public class ChatMessage {

    public static final int MAX_LENGTH = 200;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "room_id")
    private StudyRoom room;

    @ManyToOne(fetch = FetchType.LAZY)
    private Member member;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private ChatType type;

    @Column(nullable = false, length = MAX_LENGTH)
    private String content;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    protected ChatMessage() { }

    private ChatMessage(StudyRoom room, Member member, ChatType type, String content) {
        this.room = room;
        this.member = member;
        this.type = type;
        this.content = content.length() > MAX_LENGTH ? content.substring(0, MAX_LENGTH) : content;
        this.createdAt = LocalDateTime.now();
    }

    public static ChatMessage talk(StudyRoom room, Member member, String content) {
        return new ChatMessage(room, member, ChatType.TALK, content);
    }

    public static ChatMessage system(StudyRoom room, String content) {
        return new ChatMessage(room, null, ChatType.SYSTEM, content);
    }

    public Long getId() { return id; }
    public StudyRoom getRoom() { return room; }
    public Member getMember() { return member; }
    public ChatType getType() { return type; }
    public String getContent() { return content; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
