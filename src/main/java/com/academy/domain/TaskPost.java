package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * "지금 하는 일" 카드. 방 사람들에게 공유된다.
 *
 * 역할: DB task_post 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: TaskService
 * 누구를 부르나: Member, StudyRoom, TaskCategory, TaskStatus
 */
@Entity
@Table(name = "task_post")
public class TaskPost {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member member;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private StudyRoom room;

    @Column(nullable = false, length = 80)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private TaskStatus status;

    @Enumerated(EnumType.STRING)
    @Column(length = 15)
    private TaskCategory category;

    @Column(nullable = false)
    private int cheerCount;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    protected TaskPost() { }

    public TaskPost(Member member, StudyRoom room, String content, TaskCategory category) {
        this.member = member;
        this.room = room;
        this.content = content;
        this.category = category == null ? TaskCategory.ETC : category;
        this.status = TaskStatus.DOING;
        this.createdAt = LocalDateTime.now();
    }

    public void update(String content, TaskStatus status, TaskCategory category) {
        if (content != null) this.content = content;
        if (category != null) this.category = category;
        if (status != null) this.status = status;
    }

    public void increaseCheer() { this.cheerCount++; }
    public boolean isWrittenBy(Long memberId) { return member.getId().equals(memberId); }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public StudyRoom getRoom() { return room; }
    public String getContent() { return content; }
    public TaskStatus getStatus() { return status; }
    public TaskCategory getCategory() { return category == null ? TaskCategory.ETC : category; }
    public int getCheerCount() { return cheerCount; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
