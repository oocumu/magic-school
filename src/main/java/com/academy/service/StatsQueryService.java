package com.academy.service;

import com.academy.domain.*;
import com.academy.dto.ApiResponses.DailyStatResponse;
import com.academy.dto.ApiResponses.MemberSummary;
import com.academy.dto.ApiResponses.RankingEntry;
import com.academy.repository.DailyAlchemyStatRepository;
import com.academy.repository.DailyStatRepository;
import com.academy.repository.MemberBadgeRepository;
import com.academy.repository.RoomHourlyStatRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

/**
 * 통계 프로그램이 만든 테이블을 읽어서 화면/API 에 맞게 정리
 *
 * 역할: 통계 프로그램이 만든 가공 테이블을 읽어 화면/API 모양으로 정리 (랭킹, 요약, 히트맵, 물약 경제).
 * 누가 부르나: StatsPageController, MyPageController, HomeController, RoomPageController, MemberApiController, StatsApiController
 * 누구를 부르나: DailyStatRepository, RoomHourlyStatRepository, MemberBadgeRepository, DailyAlchemyStatRepository
 */
@Service
@Transactional(readOnly = true)
public class StatsQueryService {

    private final DailyStatRepository dailyStatRepository;
    private final RoomHourlyStatRepository hourlyStatRepository;
    private final MemberBadgeRepository badgeRepository;
    private final DailyAlchemyStatRepository alchemyStatRepository;

    public StatsQueryService(DailyStatRepository dailyStatRepository, RoomHourlyStatRepository hourlyStatRepository,
                             MemberBadgeRepository badgeRepository, DailyAlchemyStatRepository alchemyStatRepository) {
        this.alchemyStatRepository = alchemyStatRepository;
        this.dailyStatRepository = dailyStatRepository;
        this.hourlyStatRepository = hourlyStatRepository;
        this.badgeRepository = badgeRepository;
    }

    /** 최근 days 일의 하루 통계 (기록 없는 날은 0으로 채움) */
    public List<DailyStatResponse> daily(Long memberId, int days) {
        LocalDate to = LocalDate.now(), from = to.minusDays(days - 1L);
        Map<LocalDate, DailyStat> byDate = new HashMap<>();
        for (DailyStat d : dailyStatRepository.findByMemberIdAndStatDateBetweenOrderByStatDate(memberId, from, to)) {
            byDate.put(d.getStatDate(), d);
        }
        List<DailyStatResponse> result = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            DailyStat s = byDate.get(d);
            result.add(s != null ? DailyStatResponse.of(s)
                    : new DailyStatResponse(d.toString(), 0, 0, 0, 0, -1, 0, 0));
        }
        return result;
    }

    /** 내 요약: 오늘/최근7일/누적 집중, 현재 연속 일수, 자주 집중하는 시간 */
    public Summary summary(Long memberId) {
        List<DailyStat> all = dailyStatRepository.findByMemberIdAndStatDateBetweenOrderByStatDate(
                memberId, LocalDate.of(2000, 1, 1), LocalDate.now());
        LocalDate today = LocalDate.now();
        long todaySec = 0, weekSec = 0, totalSec = 0;
        int totalCount = 0, streak = 0, cheers = 0;
        long[] hourVotes = new long[24];
        for (DailyStat d : all) {
            totalSec += d.getFocusSeconds();
            totalCount += d.getFocusCount();
            cheers += d.getCheersReceived();
            if (d.getStatDate().equals(today)) todaySec = d.getFocusSeconds();
            if (!d.getStatDate().isBefore(today.minusDays(6))) weekSec += d.getFocusSeconds();
            if (d.getPeakHour() >= 0) hourVotes[d.getPeakHour()] += d.getFocusSeconds();
        }
        DailyStat last = dailyStatRepository.findFirstByMemberIdOrderByStatDateDesc(memberId);
        if (last != null && !last.getStatDate().isBefore(today.minusDays(1))) streak = last.getStreakDays();
        int peak = -1; long best = 0;
        for (int h = 0; h < 24; h++) if (hourVotes[h] > best) { best = hourVotes[h]; peak = h; }
        return new Summary(todaySec, weekSec, totalSec, totalCount, streak, peak, cheers);
    }

    /** 최근 7일 집중 시간 랭킹 */
    public List<RankingEntry> weeklyRanking(int limit) {
        LocalDate to = LocalDate.now(), from = to.minusDays(6);
        Map<Long, Long> sum = new HashMap<>();
        Map<Long, Member> members = new HashMap<>();
        for (DailyStat d : dailyStatRepository.findByStatDateBetween(from, to)) {
            sum.merge(d.getMember().getId(), d.getFocusSeconds(), Long::sum);
            members.put(d.getMember().getId(), d.getMember());
        }
        List<Map.Entry<Long, Long>> sorted = sum.entrySet().stream()
                .filter(e -> e.getValue() > 0)
                .sorted(Map.Entry.<Long, Long>comparingByValue().reversed()).limit(limit).toList();
        List<RankingEntry> result = new ArrayList<>();
        int rank = 1;
        for (Map.Entry<Long, Long> e : sorted) {
            result.add(new RankingEntry(rank++, MemberSummary.of(members.get(e.getKey())), e.getValue()));
        }
        return result;
    }

    /** 기숙사 컵: 최근 7일 기숙사별 집중 시간 합 (초) */
    public Map<House, Long> houseCup() {
        LocalDate to = LocalDate.now(), from = to.minusDays(6);
        Map<House, Long> cup = new EnumMap<>(House.class);
        for (House h : House.values()) cup.put(h, 0L);
        for (DailyStat d : dailyStatRepository.findByStatDateBetween(from, to)) {
            House h = d.getMember().getHouse();
            if (h != null) cup.merge(h, d.getFocusSeconds(), Long::sum);   // 배정 전 입학생은 기숙사 컵에서 빠짐
        }
        return cup;
    }

    /** 방의 시간대별 평균 인원(최근 days 일) → 24칸 히트맵. 값은 0~4 단계 */
    public int[] roomHeatmapLevels(Long roomId, int days) {
        double[] avg = roomHourlyAverage(roomId, days);
        double max = Arrays.stream(avg).max().orElse(0);
        int[] levels = new int[24];
        for (int h = 0; h < 24; h++) {
            levels[h] = max == 0 || avg[h] == 0 ? 0 : (int) Math.max(1, Math.round(avg[h] / max * 4));
        }
        return levels;
    }

    public double[] roomHourlyAverage(Long roomId, int days) {
        LocalDate to = LocalDate.now(), from = to.minusDays(days - 1L);
        double[] sum = new double[24];
        for (RoomHourlyStat s : hourlyStatRepository.findByRoomIdAndStatDateBetween(roomId, from, to)) {
            sum[s.getHourOfDay()] += s.getUniqueVisitors();
        }
        for (int h = 0; h < 24; h++) sum[h] = Math.round(sum[h] / days * 10) / 10.0;
        return sum;
    }

    /** 방에서 사람이 가장 많은 시간 (없으면 -1) */
    public int roomBusiestHour(Long roomId, int days) {
        double[] avg = roomHourlyAverage(roomId, days);
        int best = -1; double v = 0;
        for (int h = 0; h < 24; h++) if (avg[h] > v) { v = avg[h]; best = h; }
        return best;
    }

    public Set<Badge> badges(Long memberId) {
        Set<Badge> set = EnumSet.noneOf(Badge.class);
        badgeRepository.findByMemberIdOrderByEarnedAt(memberId).forEach(b -> set.add(b.getBadge()));
        return set;
    }

    /** 물약 경제: 최근 days 일 daily_alchemy_stat 을 모아 총계 · 조합왕 · 가장 많이 캔 재료 */
    public Economy economy(int days, int limit) {
        LocalDate to = LocalDate.now(), from = to.minusDays(days - 1L);
        int gathered = 0, brewed = 0, perfect = 0, sold = 0, earned = 0, spent = 0, secrets = 0;
        Map<Long, Integer> brewedBy = new HashMap<>(), earnedBy = new HashMap<>();
        Map<Long, Member> members = new HashMap<>();
        Map<String, Integer> topVotes = new HashMap<>();
        for (DailyAlchemyStat d : alchemyStatRepository.findByStatDateBetween(from, to)) {
            gathered += d.getGathered(); brewed += d.getBrewed(); perfect += d.getPerfectBrews();
            sold += d.getSold(); earned += d.getCoinsEarned(); spent += d.getCoinsSpent(); secrets += d.getSecretsFound();
            Long id = d.getMember().getId();
            members.put(id, d.getMember());
            brewedBy.merge(id, d.getBrewed(), Integer::sum);
            earnedBy.merge(id, d.getCoinsEarned(), Integer::sum);
            if (d.getTopIngredient() != null) topVotes.merge(d.getTopIngredient(), d.getGathered(), Integer::sum);
        }
        List<Brewer> brewers = new ArrayList<>();
        brewedBy.entrySet().stream().filter(e -> e.getValue() > 0)
                .sorted(Map.Entry.<Long, Integer>comparingByValue().reversed()).limit(limit)
                .forEach(e -> brewers.add(new Brewer(brewers.size() + 1, MemberSummary.of(members.get(e.getKey())),
                        e.getValue(), earnedBy.getOrDefault(e.getKey(), 0))));
        AlchemyItem top = topVotes.entrySet().stream().max(Map.Entry.comparingByValue())
                .flatMap(e -> AlchemyItem.find(e.getKey())).orElse(null);
        return new Economy(days, gathered, brewed, perfect, sold, earned, spent, secrets,
                top == null ? null : top.getEmoji() + " " + top.getLabel(), brewers);
    }

    public record Brewer(int rank, MemberSummary member, int brewed, int coinsEarned) { }

    public record Economy(int days, int gathered, int brewed, int perfectBrews, int sold, int coinsEarned,
                          int coinsSpent, int secretsFound, String topIngredient, List<Brewer> topBrewers) { }

    public record Summary(long todaySeconds, long weekSeconds, long totalSeconds, int totalCount,
                          int streakDays, int peakHour, int cheersReceived) { }
}
