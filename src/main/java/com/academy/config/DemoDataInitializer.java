package com.academy.config;

import com.academy.domain.*;
import com.academy.repository.*;
import com.academy.service.AlchemyService;
import com.academy.stats.StatsAggregator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * DB 가 비어 있을 때 한 번만: 시연용 계정·자습실을 만든다.
 *
 * academy.demo.history-days > 0 이면 "시연용 과거 기록"도 만든다.
 * 실제 사용자 로그와 똑같은 형식(room_visit, focus_session, event_log)으로
 * 회원마다 정해진 생활 패턴(아침형/올빼미형, 뽀모도로 25분/50분 등)을 따라 쌓고,
 * 이어서 통계 프로그램(StatsAggregator)을 돌려 통계 화면이 비어 보이지 않게 한다.
 * (실서비스라면 이 부분 없이 실제 사용 기록만으로 통계가 쌓인다.)
 *
 * 역할: 빈 DB 에 시연용 회원·방·과거 로그를 만들고 통계까지 돌린다 (academy.demo.enabled=true 일 때만).
 * 누가 부르나: 스프링 부트가 시작 직후 자동 실행(ApplicationRunner, @Order(1))
 * 누구를 부르나: 각종 Repository(room_visit, focus_session, event_log, alchemy_log ...) + StatsAggregator.aggregate()
 */
@Component
@Order(1)   // 공용 방 만들기(CommonRoomInitializer, Order 2)보다 먼저
@ConditionalOnProperty(name = "academy.demo.enabled", havingValue = "true", matchIfMissing = false)
public class DemoDataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataInitializer.class);

    private final MemberRepository memberRepository;
    private final StudyRoomRepository roomRepository;
    private final RoomVisitRepository visitRepository;
    private final FocusSessionRepository focusRepository;
    private final EventLogRepository eventLogRepository;
    private final TaskPostRepository taskRepository;
    private final AwayPeriodRepository awayRepository;
    private final SharedTimetableRepository sharedRepository;
    private final DailyTimetableRepository timetableRepository;
    private final ChatMessageRepository chatRepository;
    private final AlchemyLogRepository alchemyLogRepository;
    private final InventoryRepository inventoryRepository;
    private final SecretDiscoveryRepository secretRepository;
    private final PasswordEncoder encoder;
    private final StatsAggregator aggregator;
    private final int historyDays;

    public DemoDataInitializer(MemberRepository memberRepository, StudyRoomRepository roomRepository,
                               RoomVisitRepository visitRepository, FocusSessionRepository focusRepository,
                               EventLogRepository eventLogRepository, TaskPostRepository taskRepository,
                               AwayPeriodRepository awayRepository, SharedTimetableRepository sharedRepository,
                               DailyTimetableRepository timetableRepository, ChatMessageRepository chatRepository,
                               AlchemyLogRepository alchemyLogRepository, InventoryRepository inventoryRepository,
                               SecretDiscoveryRepository secretRepository, PasswordEncoder encoder, StatsAggregator aggregator,
                               @Value("${academy.demo.history-days:14}") int historyDays) {
        this.awayRepository = awayRepository;
        this.sharedRepository = sharedRepository;
        this.timetableRepository = timetableRepository;
        this.memberRepository = memberRepository;
        this.roomRepository = roomRepository;
        this.visitRepository = visitRepository;
        this.focusRepository = focusRepository;
        this.eventLogRepository = eventLogRepository;
        this.taskRepository = taskRepository;
        this.chatRepository = chatRepository;
        this.alchemyLogRepository = alchemyLogRepository;
        this.inventoryRepository = inventoryRepository;
        this.secretRepository = secretRepository;
        this.encoder = encoder;
        this.aggregator = aggregator;
        this.historyDays = historyDays;
    }

    /** 시연용 회원의 공부 습관 + 주로 하는 일 종류 + 캐릭터 모습 */
    /** 시연 회원 지팡이 (나무, 심, 길이, 색, 손잡이) */
    private static final com.academy.domain.Wand[] DEMO_WANDS = {
            new com.academy.domain.Wand("willow", "unicorn", 11, "#c9a477", "spiral"),
            new com.academy.domain.Wand("oak", "star", 12, "#5a3b24", "crystal"),
            new com.academy.domain.Wand("cherry", "phoenix", 10, "#8a5a34", "plain"),
            new com.academy.domain.Wand("holly", "dragon", 13, "#2b1d14", "knot"),
            new com.academy.domain.Wand("ebony", "unicorn", 12, "#3a2a5c", "spiral"),
            new com.academy.domain.Wand("oak", "phoenix", 11, "#6e2a35", "knot"),
    };

    private record Habit(String username, String nickname, House house, int startHour,
                         double studyChance, int sessionMinutes, int maxSessions, int roomIndex,
                         TaskCategory[] categories, AvatarLook look) { }

    private static final List<Habit> HABITS = List.of(
            new Habit("luna",   "달토끼 루나",   House.MOON,   21, 0.85, 50, 3, 0,
                    new TaskCategory[]{TaskCategory.STUDY, TaskCategory.READING},
                    new AvatarLook("POINTED", "#2b2147", null, "LONG", "#d9d2c5", "#f5d6bd", "ROUND", "OWL")),
            new Habit("hoot",   "부엉이 후트",   House.STAR,    5, 0.70, 25, 4, 2,
                    new TaskCategory[]{TaskCategory.STUDY, TaskCategory.ASSIGNMENT},
                    new AvatarLook("WIDE", "#3b2d1f", null, "SPIKY", "#6b4a2b", "#e8b98f", "SLEEPY", "GLASSES")),
            new Habit("mintie", "민트잎 민티",   House.FOREST, 14, 0.75, 25, 3, 1,
                    new TaskCategory[]{TaskCategory.CODING, TaskCategory.CREATIVE},
                    new AvatarLook("BERET", "#2f4a3a", null, "BOB", "#2e2a24", "#f2c9a0", "SMILE", "SCARF")),
            new Habit("peach",  "복숭아 피치",   House.DAWN,   10, 0.60, 50, 2, 0,
                    new TaskCategory[]{TaskCategory.READING, TaskCategory.ETC},
                    new AvatarLook("HOOD", "#5a2a34", null, "BUN", "#a0522d", "#f7d9c4", "WINK", "NONE")),
            new Habit("cocoa",  "코코아 마녀",   House.MOON,   23, 0.65, 40, 3, 3,
                    new TaskCategory[]{TaskCategory.CREATIVE, TaskCategory.CODING},
                    new AvatarLook("POINTED", "#1e1a2e", "#3d2b4f", "LONG", "#1b1410", "#c68e65", "SLEEPY", "WAND")),
            new Habit("sunny",  "해바라기 써니", House.STAR,    8, 0.80, 25, 4, 1,
                    new TaskCategory[]{TaskCategory.ASSIGNMENT, TaskCategory.STUDY},
                    new AvatarLook("NONE", "#3a2a5c", null, "SHORT", "#e0b84a", "#f2c9a0", "SMILE", "SCARF"))
    );

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (memberRepository.count() > 0) return;
        log.info("빈 DB 를 발견했어요. 시연용 데이터를 준비합니다.");

        Member admin = new Member("admin", encoder.encode("admin1234"), "교장 선생님", House.STAR);
        admin.promoteToAdmin();
        memberRepository.save(admin);

        List<Member> members = new ArrayList<>();
        for (Habit h : HABITS) {
            Member m = new Member(h.username(), encoder.encode("magic1234"), h.nickname(), h.house());
            m.changeLook(h.look());
            m.chooseWand(DEMO_WANDS[members.size() % DEMO_WANDS.length]);   // 시연 회원은 입학식을 이미 마친 상태 (기숙사·지팡이 있음)
            members.add(memberRepository.save(m));
        }
        List<StudyRoom> rooms = List.of(
                roomRepository.save(new StudyRoom("📚 고요한 도서관 3층", "말없이 각자 공부해요. 시험 기간 환영!", RoomTheme.LIBRARY, 8, admin)),
                roomRepository.save(new StudyRoom("🌿 약초 온실 작업실", "과제·코딩·그림 뭐든 OK. 응원 많이 주고받아요", RoomTheme.GREENHOUSE, 6, members.get(2))),
                roomRepository.save(new StudyRoom("🔭 새벽 별 관측탑", "아침형 마법사들의 새벽 자습", RoomTheme.OBSERVATORY, 6, members.get(1))),
                roomRepository.save(new StudyRoom("🧪 한밤의 물약 연구실", "밤샘 작업러 모여라", RoomTheme.POTION, 10,
                        RoomVisibility.PRIVATE, members.get(4))));

        if (historyDays > 0) {
            simulateHistory(members, rooms);
            simulateAlchemy(members);
            aggregator.aggregate(LocalDate.now().minusDays(historyDays), LocalDate.now());
            shareSampleTimetables(members);
        }

        // 오늘 방에 걸린 "하는 일" 카드 몇 장
        taskRepository.save(new TaskPost(members.get(0), rooms.get(0), "자료구조 기말 범위 정리하기", TaskCategory.STUDY));
        taskRepository.save(new TaskPost(members.get(3), rooms.get(0), "영어 원서 30쪽 읽기", TaskCategory.READING));
        taskRepository.save(new TaskPost(members.get(2), rooms.get(1), "포트폴리오 사이트 디자인", TaskCategory.CREATIVE));
        // 첫 번째 방 채팅 몇 줄 (실제 입장 때처럼 SYSTEM 메시지도 섞어서)
        StudyRoom first = rooms.get(0);
        chatRepository.save(ChatMessage.system(first, members.get(0).getNickname() + " 님이 들어왔어요"));
        chatRepository.save(ChatMessage.talk(first, members.get(0), "다들 오늘 목표 뭐예요? 저는 자료구조 정리!"));
        chatRepository.save(ChatMessage.talk(first, members.get(3), "원서 30쪽이요 📖 끝나면 쉬는 시간에 수다 떨어요"));
        chatRepository.save(ChatMessage.system(first, members.get(3).getNickname() + " 님이 독서 집중을 시작했어요"));
        log.info("시연용 데이터 준비 완료: 회원 {}명, 자습실 {}개", memberRepository.count(), rooms.size());
    }

    private void simulateHistory(List<Member> members, List<StudyRoom> rooms) {
        Random random = new Random(2026);   // 매번 같은 결과가 나오도록 고정 시드
        LocalDate today = LocalDate.now();
        for (int d = historyDays; d >= 1; d--) {
            LocalDate day = today.minusDays(d);
            List<RoomVisit> dayVisits = new ArrayList<>();
            for (int i = 0; i < members.size(); i++) {
                Habit h = HABITS.get(i);
                if (random.nextDouble() > h.studyChance()) continue;
                Member m = members.get(i);
                StudyRoom room = rooms.get(random.nextDouble() < 0.8 ? h.roomIndex() : random.nextInt(rooms.size()));

                LocalDateTime enter = day.atTime(h.startHour(), 0).plusMinutes(random.nextInt(90) - 30);
                RoomVisit visit = visitRepository.save(new RoomVisit(m, room, enter));
                eventLogRepository.save(new EventLog(m, room, EventType.ENTER, enter, null));

                LocalDateTime cursor = enter.plusMinutes(2 + random.nextInt(5));
                int sessions = 1 + random.nextInt(h.maxSessions());
                for (int s = 0; s < sessions; s++) {
                    TaskCategory cat = h.categories()[random.nextInt(h.categories().length)];
                    FocusSession fs = new FocusSession(m, room, cat.getLabel() + " " + (s + 1) + "회차", cat, cursor);
                    focusRepository.save(fs);
                    eventLogRepository.save(new EventLog(m, room, EventType.FOCUS_START, cursor, fs.getId()));
                    LocalDateTime end = cursor.plusMinutes(h.sessionMinutes() - 3 + random.nextInt(7));
                    fs.finish(end);
                    eventLogRepository.save(new EventLog(m, room, EventType.FOCUS_END, end, fs.getId()));
                    cursor = end.plusMinutes(5 + random.nextInt(11));   // 쉬는 시간
                    // 가끔 쉬는 시간이 길어지면 자리비움을 켠다 (하루 표에서 빈칸이 된다)
                    if (s < sessions - 1 && random.nextDouble() < 0.25) {
                        LocalDateTime awayStart = end.plusMinutes(1);
                        LocalDateTime awayEnd = awayStart.plusMinutes(20 + random.nextInt(25));
                        AwayPeriod away = new AwayPeriod(m, room, awayStart);
                        away.end(awayEnd);
                        awayRepository.save(away);
                        eventLogRepository.save(new EventLog(m, room, EventType.AWAY_START, awayStart, null));
                        eventLogRepository.save(new EventLog(m, room, EventType.AWAY_END, awayEnd, away.getId()));
                        cursor = awayEnd.plusMinutes(2);
                    }
                }
                LocalDateTime leave = cursor.minusMinutes(3);
                visit.touch(leave);
                visit.leave(leave);
                eventLogRepository.save(new EventLog(m, room, EventType.LEAVE, leave, visit.getId()));
                dayVisits.add(visit);
            }
            // 같은 방에 동시에 있었던 사람끼리 가끔 응원을 주고받는다
            for (RoomVisit a : dayVisits) {
                for (RoomVisit b : dayVisits) {
                    if (a == b || !a.getRoom().getId().equals(b.getRoom().getId())) continue;
                    LocalDateTime s = a.getEnteredAt().isAfter(b.getEnteredAt()) ? a.getEnteredAt() : b.getEnteredAt();
                    LocalDateTime e = a.getLeftAt().isBefore(b.getLeftAt()) ? a.getLeftAt() : b.getLeftAt();
                    if (s.isBefore(e) && random.nextDouble() < 0.6) {
                        eventLogRepository.save(new EventLog(a.getMember(), a.getRoom(), EventType.CHEER,
                                s.plusMinutes(random.nextInt((int) Math.max(1, java.time.Duration.between(s, e).toMinutes()))),
                                b.getMember().getId()));
                    }
                }
            }
        }
        log.info("시연용 과거 기록 {}일치 생성", historyDays);
    }

    /** 통계 프로그램이 만든 하루 표 중 두 개를 "공유된 표"로 저장해 둔다 */
    /** 회원마다 즐겨 만드는 물약 (시연용 공방 기록에 사용) */
    private static final AlchemyRecipe[] FAVORITE = {
            AlchemyRecipe.SLEEP_POTION, AlchemyRecipe.AWAKE_POTION, AlchemyRecipe.CALM_TEA,
            AlchemyRecipe.FOCUS_POTION, AlchemyRecipe.INVISIBLE_POTION, AlchemyRecipe.FOCUS_POTION };

    /**
     * 시연용 물약 공방 기록: 실제 AlchemyService 가 남기는 것과 같은 alchemy_log 형식으로
     * 채집 → 조합 → 판매를 며칠치 만들고, 골드·가방·성의 비밀도 조금 채워 둔다.
     */
    private void simulateAlchemy(List<Member> members) {
        Random random = new Random(1218);
        LocalDate today = LocalDate.now();
        int rows = 0;
        for (int i = 0; i < members.size(); i++) {
            Member m = members.get(i);
            AlchemyRecipe recipe = FAVORITE[i % FAVORITE.length];
            for (int d = historyDays; d >= 1; d--) {
                if (random.nextDouble() > 0.55) continue;
                LocalDateTime t = today.minusDays(d).atTime((HABITS.get(i).startHour() + 1) % 24, random.nextInt(40));
                for (Map.Entry<AlchemyItem, Integer> ing : recipe.getIngredients().entrySet()) {
                    alchemyLogRepository.save(new AlchemyLog(m, AlchemyLog.Action.GATHER, ing.getKey(), ing.getValue(), 0, "시연").at(t));
                    t = t.plusMinutes(2);
                    rows++;
                }
                int quality = 15 + random.nextInt(86);
                String grade = AlchemyService.grade(quality);
                AlchemyItem potion = "실패".equals(grade) ? AlchemyItem.FAILED_POTION : recipe.getPotion();
                int made = "완벽".equals(grade) ? 2 : 1;
                alchemyLogRepository.save(new AlchemyLog(m, AlchemyLog.Action.BREW, potion, made, 0, grade + " " + quality).at(t.plusMinutes(5)));
                int earned = potion.getSellPrice() * made;
                alchemyLogRepository.save(new AlchemyLog(m, AlchemyLog.Action.SELL, potion, made, earned, null).at(t.plusMinutes(8)));
                m.addCoins(earned);
                rows += 2;
            }
            // 오늘 바로 조합해 볼 수 있게 즐겨 만드는 물약 재료 한 벌 + 완성품 한 병
            recipe.getIngredients().forEach((item, qty) -> {
                Inventory inv = new Inventory(m, item);
                inv.add(qty);
                inventoryRepository.save(inv);
            });
            Inventory bottle = new Inventory(m, recipe.getPotion());
            bottle.add(1);
            inventoryRepository.save(bottle);
        }
        // 루나는 성의 비밀 3개를 이미 찾은 상태 (도감 · 통계 시연용)
        Member luna = members.get(0);
        CastleSecret[] found = { CastleSecret.PORTRAIT, CastleSecret.MOVING_STAIR, CastleSecret.TOILET_GHOST };
        for (int k = 0; k < found.length; k++) {
            secretRepository.save(new SecretDiscovery(luna, found[k]).at(today.minusDays(3L - k).atTime(21, 10 + k * 7)));
        }
        log.info("시연용 물약 공방 기록 {}줄, 성의 비밀 {}개 생성", rows, found.length);
    }

    private void shareSampleTimetables(List<Member> members) {
        String[] comments = {"오늘은 밤에 집중이 잘 됐어요 🌙", "새벽 공부 성공! 다들 화이팅"};
        int shared = 0;
        for (int i = 0; i < 2; i++) {
            Member m = members.get(i);
            for (int d = 1; d <= historyDays && shared <= i; d++) {
                var t = timetableRepository.findByMemberIdAndStatDate(m.getId(), LocalDate.now().minusDays(d));
                if (t.isPresent() && t.get().getSlots().chars().anyMatch(c -> c != '-' && c != '.')) {
                    long focus = t.get().getSlots().chars().filter(c -> c != '-' && c != '.').count() * 600;
                    sharedRepository.save(new SharedTimetable("demo" + (i + 1) + "share", m, t.get().getStatDate(),
                            t.get().getSlots(), focus, comments[i]));
                    shared++;
                }
            }
        }
    }
}
