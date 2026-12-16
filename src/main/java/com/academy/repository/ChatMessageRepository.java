package com.academy.repository;

import com.academy.domain.ChatMessage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

/**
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
