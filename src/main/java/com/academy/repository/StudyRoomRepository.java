package com.academy.repository;

import com.academy.domain.StudyRoom;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

/**
 */
public interface StudyRoomRepository extends JpaRepository<StudyRoom, Long> {
    @Query("select r from StudyRoom r join fetch r.owner order by r.createdAt desc")
    List<StudyRoom> findAllWithOwner();

    List<StudyRoom> findByTitleContainingOrderByCreatedAtDesc(String keyword);

    @Query("select r from StudyRoom r where r.common = true")
    List<StudyRoom> findCommonRooms();

    /** 숨겨진 방 (secret = CHAMBER / REQUIREMENT) */
    @Query("select r from StudyRoom r where r.secret = :secret")
    List<StudyRoom> findSecretRoom(@Param("secret") String secret);

    /** 기숙사 휴게실 */
    @Query("select r from StudyRoom r where r.common = true and r.house = :house")
    List<StudyRoom> findHouseLounge(@Param("house") com.academy.domain.House house);
}
