package com.academy.service;

import com.academy.domain.EventLog;
import com.academy.domain.EventType;
import com.academy.domain.Member;
import com.academy.domain.StudyRoom;
import com.academy.repository.EventLogRepository;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/**
 * [데이터 수집기] 사용자의 행동을 event_log 테이블에 한 줄씩 기록한다.
 * 입장/퇴장/집중 시작/집중 종료/응원 이 일어날 때마다 각 서비스가 호출.
 *
 * 역할: [데이터 수집기] 사용자 행동(입장/퇴장/집중/응원/자리비움)을 event_log 에 한 줄씩 쌓는다.
 * 누가 부르나: PresenceService, FocusService, TaskService
 * 누구를 부르나: EventLogRepository.save() → event_log 테이블 (나중에 StatsAggregator 가 읽음)
 */
@Component
public class EventLogger {

    private final EventLogRepository repository;

    public EventLogger(EventLogRepository repository) { this.repository = repository; }

    public void record(Member member, StudyRoom room, EventType type, LocalDateTime at, Long refId) {
        repository.save(new EventLog(member, room, type, at, refId));
    }
}
