package com.academy.service;

import com.academy.dto.ApiResponses.PositionResponse;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 3D 방 안에서 각자 서 있는 위치. 1초마다 바뀌는 값이라 DB 가 아니라 메모리에만 둔다.
 * (서버를 다시 켜면 사라져도 되는 값)
 *
 * 역할: 3D 방 안의 위치(x, z, 방향, 앉음)를 메모리에만 보관 (자주 바뀌어 DB 에 안 넣음).
 * 누가 부르나: PresenceService(updatePosition / positions / 퇴장 때 remove)
 * 누구를 부르나: 없음 (ConcurrentHashMap)
 */
@Component
public class PositionStore {

    private final Map<Long, Map<Long, PositionResponse>> rooms = new ConcurrentHashMap<>();

    public void put(Long roomId, Long memberId, double x, double z, double facing, boolean sitting) {
        rooms.computeIfAbsent(roomId, k -> new ConcurrentHashMap<>())
             .put(memberId, new PositionResponse(memberId, round(x), round(z), round(facing), sitting));
    }

    public List<PositionResponse> list(Long roomId) {
        return List.copyOf(rooms.getOrDefault(roomId, Map.of()).values());
    }

    public void remove(Long roomId, Long memberId) {
        Map<Long, PositionResponse> m = rooms.get(roomId);
        if (m != null) m.remove(memberId);
    }

    public void clearRoom(Long roomId) { rooms.remove(roomId); }

    private static double round(double v) { return Math.round(v * 100) / 100.0; }
}
