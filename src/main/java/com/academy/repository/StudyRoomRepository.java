package com.academy.repository;

import com.academy.domain.StudyRoom;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

/**
 * 역할: study_room 테이블을 읽고 쓰는 창구. 인터페이스만 쓰면 Spring Data JPA 가 구현을 자동으로 만든다.
 * 누가 부르나: RoomService, CastleService, StatsAggregator, CommonRoomInitializer, DemoDataInitializer
 * 누구를 부르나: SQLite 의 study_room 테이블 (메서드 이름 규칙·@Query(JPQL)로 SQL 이 만들어짐)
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
