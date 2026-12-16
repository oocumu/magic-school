package com.academy.stats;

import com.academy.domain.*;
import com.academy.dto.ApiResponses.AggregationResult;
import com.academy.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * ★ 데이터 구성(생성) 프로그램의 핵심 ★
 *
 * [원본 데이터]                        [가공 결과 테이블]
 *  event_log   (입장/퇴장/집중/응원)  ┐
 *  room_visit  (입장~퇴장 구간)      ├─▶  daily_stat       회원별 하루 요약
 *  focus_session (타이머 구간)       │    room_hourly_stat 방별 시간대 혼잡도
 *  away_period (자리비움 구간)       ┘    member_badge     규칙 기반 칭호
 *                                         daily_timetable  10분 단위 하루 표(144칸)
 *  alchemy_log (채집/조합/판매/구매)  ┐
 *  secret_discovery (성의 비밀 발견)  ┘─▶  daily_alchemy_stat 회원별 하루 물약 경제 요약
 *
 * 핵심 알고리즘
 *  1) 구간 자르기: 자정이나 정각을 넘는 구간(예: 23:40~00:20 집중)을 날짜·시간 칸에 겹친 만큼만 나눠 담는다.
 *  2) 동시 접속 최대치: 입장(+1)/퇴장(-1) 이벤트를 시간순으로 훑는 스윕 라인(sweep line).
 *  3) 연속 집중 일수: 전날 streak + 1 (하루 집중 1분 이상일 때).
 *  4) 칭호: 가공된 통계에 규칙을 적용해 자동 부여.
 *  5) 하루 표: TimetableBuilder 로 10분 칸마다 가장 오래 한 일(종류)을 고른다. 자리비움은 빈칸.
 *  6) 물약 경제: 공방 로그를 행동별로 더하고(채집/조합/판매/구매), 등급(완벽/실패)과 골드 흐름, 가장 많이 캔 재료를 구한다.
 *
 * 같은 날짜를 다시 계산하면 그 날짜의 결과를 지우고 새로 만든다(멱등).
 * 웹 서버 안에서는 10분마다(StatsScheduler), 따로 실행할 때는 StatsBatchApplication 이 호출한다.
 *
 * 역할: 원본 로그 → 가공 테이블(daily_stat, room_hourly_stat, member_badge, daily_timetable, daily_alchemy_stat).
 * 누가 부르나: StatsScheduler(10분마다), StatsBatchApplication(단독 실행), StatsApiController(관리자 수동), DemoDataInitializer
 * 누구를 부르나: EventLog·RoomVisit·FocusSession·AwayPeriod·AlchemyLog·SecretDiscovery Repository(읽기) → 가공 Repository(쓰기), TimetableBuilder
 */
@Component
public class StatsAggregator {

    private static final Logger log = LoggerFactory.getLogger(StatsAggregator.class);
    private static final long MIN_FOCUS_FOR_STREAK = 60;          // 1분
    private static final long BADGE_HOUR_THRESHOLD = 10 * 60;     // 특정 시간대 칭호: 10분 이상
    private static final long HOURGLASS_SECONDS = 3 * 60 * 60;    // 하루 3시간

    private final EventLogRepository eventLogRepository;
    private final RoomVisitRepository visitRepository;
    private final FocusSessionRepository focusRepository;
    private final DailyStatRepository dailyStatRepository;
    private final RoomHourlyStatRepository hourlyStatRepository;
    private final MemberBadgeRepository badgeRepository;
    private final MemberRepository memberRepository;
    private final StudyRoomRepository roomRepository;
    private final AwayPeriodRepository awayRepository;
    private final DailyTimetableRepository timetableRepository;
    private final AlchemyLogRepository alchemyLogRepository;
    private final SecretDiscoveryRepository secretRepository;
    private final DailyAlchemyStatRepository alchemyStatRepository;

    public StatsAggregator(EventLogRepository eventLogRepository, RoomVisitRepository visitRepository,
                           FocusSessionRepository focusRepository, DailyStatRepository dailyStatRepository,
                           RoomHourlyStatRepository hourlyStatRepository, MemberBadgeRepository badgeRepository,
                           MemberRepository memberRepository, StudyRoomRepository roomRepository,
                           AwayPeriodRepository awayRepository, DailyTimetableRepository timetableRepository,
                           AlchemyLogRepository alchemyLogRepository, SecretDiscoveryRepository secretRepository,
                           DailyAlchemyStatRepository alchemyStatRepository) {
        this.alchemyLogRepository = alchemyLogRepository;
        this.secretRepository = secretRepository;
        this.alchemyStatRepository = alchemyStatRepository;
        this.awayRepository = awayRepository;
        this.timetableRepository = timetableRepository;
        this.eventLogRepository = eventLogRepository;
        this.visitRepository = visitRepository;
        this.focusRepository = focusRepository;
        this.dailyStatRepository = dailyStatRepository;
        this.hourlyStatRepository = hourlyStatRepository;
        this.badgeRepository = badgeRepository;
        this.memberRepository = memberRepository;
        this.roomRepository = roomRepository;
    }

    /** 로그가 처음 쌓인 날부터 오늘까지 전부 다시 계산 */
    @Transactional
    public AggregationResult aggregateAll() {
        EventLog first = eventLogRepository.findFirstByOrderByOccurredAtAsc();
        LocalDate from = first == null ? LocalDate.now() : first.getOccurredAt().toLocalDate();
        AlchemyLog firstAlchemy = alchemyLogRepository.findFirstByOrderByCreatedAtAsc();
        if (firstAlchemy != null && firstAlchemy.getCreatedAt().toLocalDate().isBefore(from)) {
            from = firstAlchemy.getCreatedAt().toLocalDate();
        }
        return aggregate(from, LocalDate.now());
    }

    @Transactional
    public AggregationResult aggregate(LocalDate from, LocalDate to) {
        long started = System.currentTimeMillis();
        int daily = 0, hourly = 0, alchemy = 0;
        Map<Long, Set<Badge>> earned = new HashMap<>();

        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            DayResult r = aggregateDay(day, earned);
            daily += r.daily;
            hourly += r.hourly;
            alchemy += aggregateAlchemyDay(day);
        }
        int newBadges = awardBadges(earned);
        long elapsed = System.currentTimeMillis() - started;
        log.info("통계 가공 완료 {} ~ {}: daily_stat {}행, room_hourly_stat {}행, daily_alchemy_stat {}행, 새 칭호 {}개 ({}ms)",
                from, to, daily, hourly, alchemy, newBadges, elapsed);
        return new AggregationResult(from.toString(), to.toString(), daily, hourly, alchemy, newBadges, elapsed);
    }

    // ────────────────────────────── 하루 계산 ──────────────────────────────

    private DayResult aggregateDay(LocalDate day, Map<Long, Set<Badge>> earned) {
        LocalDateTime dayStart = day.atStartOfDay();
        LocalDateTime dayEnd = dayStart.plusDays(1);
        LocalDateTime now = LocalDateTime.now();

        dailyStatRepository.deleteByStatDate(day);
        hourlyStatRepository.deleteByStatDate(day);
        timetableRepository.deleteByStatDate(day);
        dailyStatRepository.flush();

        List<FocusSession> sessions = focusRepository.findDoneOverlapping(dayStart, dayEnd);
        List<RoomVisit> visits = visitRepository.findOverlapping(dayStart, dayEnd);
        List<EventLog> events = eventLogRepository.findByOccurredAtBetweenOrderByOccurredAt(dayStart, dayEnd.minusNanos(1));
        List<AwayPeriod> aways = awayRepository.findOverlapping(dayStart, dayEnd);

        Map<Long, MemberDay> members = new HashMap<>();

        // 1) 집중 시간: 세션을 시간 칸(0~23시)으로 잘라서 더한다
        for (FocusSession s : sessions) {
            MemberDay md = members.computeIfAbsent(s.getMember().getId(), k -> new MemberDay());
            long[] perHour = splitByHour(s.getStartedAt(), s.getEndedAt(), dayStart);
            long total = 0;
            for (int h = 0; h < 24; h++) { md.focusByHour[h] += perHour[h]; total += perHour[h]; }
            md.focusSeconds += total;
            if (!s.getEndedAt().isBefore(dayStart) && s.getEndedAt().isBefore(dayEnd)) {
                md.focusCount++;
                md.longest = Math.max(md.longest, s.getFocusSeconds());
            }
        }
        // 2) 머문 시간: 방문 구간 중 이 날에 겹친 부분 − 자리비움
        for (RoomVisit v : visits) {
            MemberDay md = members.computeIfAbsent(v.getMember().getId(), k -> new MemberDay());
            md.staySeconds += overlap(v.getEnteredAt(), visitEnd(v, now), dayStart, dayEnd);
            md.visitSpans.add(TimetableBuilder.Span.of(v.getEnteredAt(), visitEnd(v, now)));
        }
        for (AwayPeriod a : aways) {
            MemberDay md = members.computeIfAbsent(a.getMember().getId(), k -> new MemberDay());
            LocalDateTime end = a.getEndedAt() == null ? now : a.getEndedAt();
            md.staySeconds = Math.max(0, md.staySeconds - overlap(a.getStartedAt(), end, dayStart, dayEnd));
            md.awaySpans.add(TimetableBuilder.Span.of(a.getStartedAt(), end));
        }
        for (FocusSession s : sessions) {
            members.get(s.getMember().getId()).focusSpans
                    .add(new TimetableBuilder.Span(s.getStartedAt(), s.getEndedAt(), s.getCategory()));
        }
        // 3) 원본 로그에서 횟수 세기
        for (EventLog e : events) {
            Long memberId = e.getMember().getId();
            switch (e.getType()) {
                case ENTER -> members.computeIfAbsent(memberId, k -> new MemberDay()).visitCount++;
                case CHEER -> {
                    members.computeIfAbsent(memberId, k -> new MemberDay()).cheersGiven++;
                    if (e.getRefId() != null) members.computeIfAbsent(e.getRefId(), k -> new MemberDay()).cheersReceived++;
                }
                default -> { }
            }
        }

        // 4) daily_stat 저장 + 연속 일수 + 칭호 후보
        int dailyRows = 0;
        for (Map.Entry<Long, MemberDay> entry : members.entrySet()) {
            Long memberId = entry.getKey();
            MemberDay md = entry.getValue();
            Optional<Member> member = memberRepository.findById(memberId);
            if (member.isEmpty()) continue;

            int streak = 0;
            if (md.focusSeconds >= MIN_FOCUS_FOR_STREAK) {
                streak = 1 + previousStreak(memberId, day);
            }
            DailyStat stat = new DailyStat(member.get(), day);
            stat.fill(md.focusSeconds, md.focusCount, md.longest, md.visitCount, md.staySeconds,
                    md.peakHour(), md.cheersGiven, md.cheersReceived, streak);
            dailyStatRepository.save(stat);
            dailyRows++;

            // 10분 단위 하루 표
            TimetableBuilder.Result tt = TimetableBuilder.build(dayStart, md.focusSpans, md.visitSpans, md.awaySpans);
            timetableRepository.save(new DailyTimetable(member.get(), day, tt.slots()));

            Set<Badge> b = earned.computeIfAbsent(memberId, k -> EnumSet.noneOf(Badge.class));
            if (md.focusCount > 0) b.add(Badge.FIRST_SPELL);
            if (md.focusByHour[4] + md.focusByHour[5] + md.focusByHour[6] >= BADGE_HOUR_THRESHOLD) b.add(Badge.DAWN_OWL);
            if (md.focusByHour[22] + md.focusByHour[23] + md.focusByHour[0] + md.focusByHour[1] >= BADGE_HOUR_THRESHOLD) b.add(Badge.NIGHT_WITCH);
            if (md.focusSeconds >= HOURGLASS_SECONDS) b.add(Badge.HOURGLASS);
            if (streak >= 3) b.add(Badge.STREAK_3);
            if (streak >= 7) b.add(Badge.STREAK_7);
        }
        dailyStatRepository.flush();

        // 5) room_hourly_stat: 방 × 시간대
        int hourlyRows = aggregateRoomHours(day, dayStart, sessions, visits, now);
        return new DayResult(dailyRows, hourlyRows);
    }

    private int aggregateRoomHours(LocalDate day, LocalDateTime dayStart, List<FocusSession> sessions,
                                   List<RoomVisit> visits, LocalDateTime now) {
        Map<Long, List<RoomVisit>> visitsByRoom = new HashMap<>();
        for (RoomVisit v : visits) visitsByRoom.computeIfAbsent(v.getRoom().getId(), k -> new ArrayList<>()).add(v);
        Map<Long, long[]> focusByRoom = new HashMap<>();
        for (FocusSession s : sessions) {
            long[] arr = focusByRoom.computeIfAbsent(s.getRoom().getId(), k -> new long[24]);
            long[] perHour = splitByHour(s.getStartedAt(), s.getEndedAt(), dayStart);
            for (int h = 0; h < 24; h++) arr[h] += perHour[h];
        }
        Set<Long> roomIds = new HashSet<>(visitsByRoom.keySet());
        roomIds.addAll(focusByRoom.keySet());

        int rows = 0;
        for (Long roomId : roomIds) {
            Optional<StudyRoom> room = roomRepository.findById(roomId);
            if (room.isEmpty()) continue;
            List<RoomVisit> rv = visitsByRoom.getOrDefault(roomId, List.of());
            long[] focus = focusByRoom.getOrDefault(roomId, new long[24]);
            for (int h = 0; h < 24; h++) {
                LocalDateTime hs = dayStart.plusHours(h), he = hs.plusHours(1);
                Set<Long> unique = new HashSet<>();
                List<long[]> sweep = new ArrayList<>();   // [시각(초), +1/-1]
                for (RoomVisit v : rv) {
                    LocalDateTime s = max(v.getEnteredAt(), hs), e = min(visitEnd(v, now), he);
                    if (s.isBefore(e)) {
                        unique.add(v.getMember().getId());
                        sweep.add(new long[]{Duration.between(hs, s).getSeconds(), +1});
                        sweep.add(new long[]{Duration.between(hs, e).getSeconds(), -1});
                    }
                }
                if (unique.isEmpty() && focus[h] == 0) continue;
                hourlyStatRepository.save(new RoomHourlyStat(room.get(), day, h, unique.size(), peakConcurrent(sweep), focus[h]));
                rows++;
            }
        }
        return rows;
    }

    // ────────────────────────────── 물약 경제 ──────────────────────────────

    /** alchemy_log + secret_discovery → daily_alchemy_stat (하루치, 멱등) */
    private int aggregateAlchemyDay(LocalDate day) {
        LocalDateTime dayStart = day.atStartOfDay(), dayEnd = dayStart.plusDays(1);
        alchemyStatRepository.deleteByStatDate(day);
        alchemyStatRepository.flush();

        Map<Long, AlchemyDay> byMember = new HashMap<>();
        Map<Long, Member> members = new HashMap<>();
        for (AlchemyLog l : alchemyLogRepository.findInRange(dayStart, dayEnd)) {
            members.put(l.getMember().getId(), l.getMember());
            byMember.computeIfAbsent(l.getMember().getId(), k -> new AlchemyDay()).add(l);
        }
        for (SecretDiscovery d : secretRepository.findByDiscoveredAtGreaterThanEqualAndDiscoveredAtLessThan(dayStart, dayEnd)) {
            members.put(d.getMember().getId(), d.getMember());
            byMember.computeIfAbsent(d.getMember().getId(), k -> new AlchemyDay()).secretsFound++;
        }
        int rows = 0;
        for (Map.Entry<Long, AlchemyDay> e : byMember.entrySet()) {
            AlchemyDay a = e.getValue();
            DailyAlchemyStat stat = new DailyAlchemyStat(members.get(e.getKey()), day);
            stat.fill(a.gathered, a.brewed, a.perfect, a.failed, a.sold, a.bought,
                      a.earned, a.spent, a.secretsFound, a.topIngredient());
            alchemyStatRepository.save(stat);
            rows++;
        }
        return rows;
    }

    /** 한 회원의 하루 공방 기록 누적용. 단위 테스트에서 직접 쓸 수 있게 package-private. */
    static final class AlchemyDay {
        int gathered, brewed, perfect, failed, sold, bought, earned, spent, secretsFound;
        final Map<AlchemyItem, Integer> gatheredByItem = new EnumMap<>(AlchemyItem.class);

        void add(AlchemyLog l) {
            switch (l.getAction()) {
                case GATHER -> { gathered += l.getQty(); gatheredByItem.merge(l.getItem(), l.getQty(), Integer::sum); }
                case BREW -> {
                    brewed += l.getQty();
                    String detail = l.getDetail() == null ? "" : l.getDetail();
                    if (detail.startsWith("완벽")) perfect++;
                    if (detail.startsWith("실패")) failed++;
                }
                case SELL -> { sold += l.getQty(); earned += Math.max(0, l.getCoins()); }
                case BUY -> { bought += l.getQty(); spent += Math.max(0, -l.getCoins()); }
            }
        }

        String topIngredient() {
            return gatheredByItem.entrySet().stream()
                    .max(Map.Entry.<AlchemyItem, Integer>comparingByValue()
                            .thenComparing(en -> -en.getKey().ordinal()))
                    .map(en -> en.getKey().name()).orElse(null);
        }
    }

    // ────────────────────────────── 칭호 ──────────────────────────────

    private int awardBadges(Map<Long, Set<Badge>> earned) {
        // 누적 응원 칭호는 전체 원본 로그 기준
        for (Member m : memberRepository.findAll()) {
            Set<Badge> b = earned.computeIfAbsent(m.getId(), k -> EnumSet.noneOf(Badge.class));
            if (eventLogRepository.countByMemberIdAndType(m.getId(), EventType.CHEER) >= 10) b.add(Badge.WARM_HEART);
            if (eventLogRepository.countByTypeAndRefId(EventType.CHEER, m.getId()) >= 10) b.add(Badge.BELOVED);
        }
        int created = 0;
        for (Map.Entry<Long, Set<Badge>> e : earned.entrySet()) {
            for (Badge badge : e.getValue()) {
                if (!badgeRepository.existsByMemberIdAndBadge(e.getKey(), badge)) {
                    memberRepository.findById(e.getKey()).ifPresent(m -> badgeRepository.save(new MemberBadge(m, badge)));
                    created++;
                }
            }
        }
        return created;
    }

    // ────────────────────────────── 계산 도우미 ──────────────────────────────

    private int previousStreak(Long memberId, LocalDate day) {
        return dailyStatRepository.findByMemberIdAndStatDateBetweenOrderByStatDate(memberId, day.minusDays(1), day.minusDays(1))
                .stream().findFirst().map(DailyStat::getStreakDays).orElse(0);
    }

    /** [start, end) 구간을 dayStart 기준 24개 시간 칸으로 잘라 칸마다 겹친 초를 돌려준다. */
    static long[] splitByHour(LocalDateTime start, LocalDateTime end, LocalDateTime dayStart) {
        long[] result = new long[24];
        for (int h = 0; h < 24; h++) {
            LocalDateTime hs = dayStart.plusHours(h);
            result[h] = overlap(start, end, hs, hs.plusHours(1));
        }
        return result;
    }

    /** 두 구간이 겹친 길이(초) */
    static long overlap(LocalDateTime aStart, LocalDateTime aEnd, LocalDateTime bStart, LocalDateTime bEnd) {
        LocalDateTime s = max(aStart, bStart), e = min(aEnd, bEnd);
        return s.isBefore(e) ? Duration.between(s, e).getSeconds() : 0;
    }

    /** 스윕 라인: 시각순 정렬 후 +1/-1 을 누적하며 최댓값. 같은 시각이면 퇴장(-1)을 먼저 처리. */
    static int peakConcurrent(List<long[]> events) {
        events.sort((a, b) -> a[0] != b[0] ? Long.compare(a[0], b[0]) : Long.compare(a[1], b[1]));
        int cur = 0, peak = 0;
        for (long[] ev : events) { cur += (int) ev[1]; peak = Math.max(peak, cur); }
        return peak;
    }

    private static LocalDateTime visitEnd(RoomVisit v, LocalDateTime now) {
        if (v.getLeftAt() != null) return v.getLeftAt();
        return v.getLastSeenAt().isAfter(now) ? now : v.getLastSeenAt();
    }

    private static LocalDateTime max(LocalDateTime a, LocalDateTime b) { return a.isAfter(b) ? a : b; }
    private static LocalDateTime min(LocalDateTime a, LocalDateTime b) { return a.isBefore(b) ? a : b; }

    /** 한 회원의 하루 계산용 임시 묶음 */
    private static final class MemberDay {
        long focusSeconds, longest, staySeconds;
        int focusCount, visitCount, cheersGiven, cheersReceived;
        final long[] focusByHour = new long[24];
        final List<TimetableBuilder.Span> focusSpans = new ArrayList<>();
        final List<TimetableBuilder.Span> visitSpans = new ArrayList<>();
        final List<TimetableBuilder.Span> awaySpans = new ArrayList<>();

        int peakHour() {
            int best = -1; long bestVal = 0;
            for (int h = 0; h < 24; h++) if (focusByHour[h] > bestVal) { bestVal = focusByHour[h]; best = h; }
            return best;
        }
    }

    private record DayResult(int daily, int hourly) { }
}
