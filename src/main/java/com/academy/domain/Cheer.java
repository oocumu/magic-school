package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 다른 사람의 "하는 일" 에 보내는 응원.
 *
 * 역할: DB cheer 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: TaskService.cheer()
 * 누구를 부르나: Member(보낸 사람), TaskPost, CheerType
 */
@Entity
@Table(name = "cheer")
public class Cheer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member sender;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private TaskPost task;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private CheerType type;

    @Column(length = 50)
    private String message;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    protected Cheer() { }

    public Cheer(Member sender, TaskPost task, CheerType type, String message) {
        this.sender = sender;
        this.task = task;
        this.type = type;
        this.message = message;
        this.createdAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public Member getSender() { return sender; }
    public TaskPost getTask() { return task; }
    public CheerType getType() { return type; }
    public String getMessage() { return message; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
