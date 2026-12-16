package com.academy.repository;

import com.academy.domain.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
 * 역할: chat_message 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: ChatService, CommonRoomInitializer, DemoDataInitializer, RoomService(삭제)
 * 누구를 부르나: SQLite 의 chat_message 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
 */
public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    /** 최근 메시지 (최신순) — 처음 들어왔을 때 50개 */
    @Query("select c from ChatMessage c left join fetch c.member where c.room.id = :roomId order by c.id desc")
    List<ChatMessage> findRecent(@Param("roomId") Long roomId, Pageable pageable);

    /** lastId 이후에 새로 올라온 메시지 (오래된 순) — 2초마다 폴링 */
    @Query("select c from ChatMessage c left join fetch c.member where c.room.id = :roomId and c.id > :after order by c.id asc")
    List<ChatMessage> findAfter(@Param("roomId") Long roomId, @Param("after") Long after, Pageable pageable);

    @Modifying
    @Query("delete from ChatMessage c where c.room.id = :roomId")
    void deleteByRoomId(@Param("roomId") Long roomId);
}
