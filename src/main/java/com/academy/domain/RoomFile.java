package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * 방에 공유된 자료 파일(업로드/다운로드). 실제 파일은 uploads 폴더, 정보만 DB 에 저장.
 *
 * 역할: DB room_file 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: RoomFileService(업로드·다운로드), RoomService(방 삭제)
 * 누구를 부르나: StudyRoom, Member(올린 사람)
 */
@Entity
@Table(name = "room_file")
public class RoomFile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private StudyRoom room;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Member uploader;

    @Column(nullable = false)
    private String originalName;     // 사용자가 올린 원래 이름

    @Column(nullable = false, unique = true)
    private String storedName;       // 서버에 저장한 이름(UUID) - 이름 충돌/경로 공격 방지

    private String contentType;

    @Column(nullable = false)
    private long size;

    @Column(nullable = false)
    private int downloadCount;

    @Column(nullable = false)
    private LocalDateTime uploadedAt;

    protected RoomFile() { }

    public RoomFile(StudyRoom room, Member uploader, String originalName, String storedName,
                    String contentType, long size) {
        this.room = room;
        this.uploader = uploader;
        this.originalName = originalName;
        this.storedName = storedName;
        this.contentType = contentType;
        this.size = size;
        this.uploadedAt = LocalDateTime.now();
    }

    public void increaseDownload() { this.downloadCount++; }

    public Long getId() { return id; }
    public StudyRoom getRoom() { return room; }
    public Member getUploader() { return uploader; }
    public String getOriginalName() { return originalName; }
    public String getStoredName() { return storedName; }
    public String getContentType() { return contentType; }
    public long getSize() { return size; }
    public int getDownloadCount() { return downloadCount; }
    public LocalDateTime getUploadedAt() { return uploadedAt; }
}
