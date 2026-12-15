package com.academy.config;

import com.academy.domain.ChatMessage;
import com.academy.domain.CastleSecret;
import com.academy.domain.House;
import com.academy.domain.RoomTheme;
import com.academy.domain.Member;
import com.academy.domain.StudyRoom;
import com.academy.repository.ChatMessageRepository;
import com.academy.repository.MemberRepository;
import com.academy.repository.StudyRoomRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 서버를 켤 때마다: 모두가 함께 있는 공용 방 "대연회장"과 기숙사 휴게실 4개 중 없는 것을 만든다.
 * 공용 방은 수정/삭제할 수 없다 (RoomService 에서 막음).
 */
@Component
@Order(2)
public class CommonRoomInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(CommonRoomInitializer.class);

    private final StudyRoomRepository roomRepository;
    private final MemberRepository memberRepository;
    private final PasswordEncoder encoder;
    private final ChatMessageRepository chatRepository;

    public CommonRoomInitializer(StudyRoomRepository roomRepository, MemberRepository memberRepository,
                                 PasswordEncoder encoder, ChatMessageRepository chatRepository) {
        this.roomRepository = roomRepository;
        this.memberRepository = memberRepository;
        this.encoder = encoder;
        this.chatRepository = chatRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Member owner = memberRepository.findByUsername("admin").orElseGet(() -> {
            Member admin = new Member("admin", encoder.encode("admin1234"), "교장 선생님", House.STAR);
            admin.promoteToAdmin();
            log.info("관리자 계정(admin / admin1234)을 만들었어요.");
            return memberRepository.save(admin);
        });
        boolean hallExists = roomRepository.findCommonRooms().stream().anyMatch(StudyRoom::isGreatHall);
        if (!hallExists) openGreatHall(owner);
        // 기숙사 휴게실은 기숙사마다 따로 확인 (예전 DB에도 없는 것만 새로 만든다)
        for (House h : House.values()) {
            if (roomRepository.findHouseLounge(h).isEmpty()) openLounge(h, owner);
        }
        // 성 안에 숨겨진 방 2개 (찾아낸 사람만 들어갈 수 있음)
        openSecretRoom(CastleSecret.CHAMBER, "🐍 비밀의 방",
                "화장실 세면대 아래로 이어진 깊은 지하 방. 초록빛 물웅덩이와 뱀 석상 사이에서 조용히 집중해요.",
                RoomTheme.SECRET_CHAMBER, owner);
        openSecretRoom(CastleSecret.REQUIREMENT, "🚪 필요의 방",
                "간절히 바라는 사람 앞에만 나타나는 방. 필요한 건 다 있어요: 푹신한 쿠션, 책, 따뜻한 차.",
                RoomTheme.REQUIREMENT, owner);
        // 노크턴 대도서관 (예전 DB에 없으면 새로 만든다. 기존 방 번호가 바뀌지 않도록 맨 마지막에 만든다)
        if (roomRepository.findCommonRooms().stream().noneMatch(StudyRoom::isGrandLibrary)) openLibrary(owner);
    }

    private void openSecretRoom(CastleSecret secret, String title, String description, RoomTheme theme, Member owner) {
        if (!roomRepository.findSecretRoom(secret.name()).isEmpty()) return;
        StudyRoom room = roomRepository.save(StudyRoom.secretRoom(secret, title, description, theme, owner));
        chatRepository.save(ChatMessage.system(room, secret.getEmoji() + " " + secret.getLabel() + "을 찾아냈군요! 이 방은 비밀을 아는 마법사만 들어올 수 있어요."));
        log.info("숨겨진 방 '{}'을 만들었어요.", title);
    }

    private void openGreatHall(Member owner) {
        StudyRoom hall = roomRepository.save(StudyRoom.common("🏰 대연회장",
                "노크턴의 모든 마법사가 함께 앉는 공용 방. 떠다니는 촛불 아래에서 각자의 주문을 연습해요.", 100, owner));
        // 첫 화면이 비어 보이지 않게 채팅 몇 줄. 시연 회원이 없으면(데모 끔) 안내 문구만.
        chatRepository.save(ChatMessage.system(hall, "🕯️ 대연회장에 촛불이 켜졌어요. 서로 다정하게 인사해요!"));
        memberRepository.findByUsername("luna").ifPresent(m ->
                chatRepository.save(ChatMessage.talk(hall, m, "안녕하세요! 오늘도 같이 집중해요 ✨")));
        memberRepository.findByUsername("hoot").ifPresent(m ->
                chatRepository.save(ChatMessage.talk(hall, m, "저는 50분 공부하고 10분 쉴게요. 화이팅!")));
        log.info("공용 방 '대연회장'을 열었어요.");
    }

    /** 노크턴 대도서관 + 환영 채팅 */
    private void openLibrary(Member owner) {
        StudyRoom lib = roomRepository.save(StudyRoom.grandLibrary(owner));
        chatRepository.save(ChatMessage.system(lib, "📚 대도서관의 초록 램프가 켜졌어요. 도서관에서는 작은 목소리로 이야기해요 🤫"));
        memberRepository.findByUsername("cocoa").ifPresent(m ->
                chatRepository.save(ChatMessage.talk(lib, m, "창가 자리 햇살… 아니 달빛 최고예요 🌙")));
        memberRepository.findByUsername("mintie").ifPresent(m ->
                chatRepository.save(ChatMessage.talk(lib, m, "약초학 책 찾았어요! 같이 읽을 사람? 🌿")));
        log.info("공용 방 '노크턴 대도서관'을 열었어요.");
    }

    /** 기숙사 휴게실 + 환영 채팅 (그 기숙사 시연 회원이 있으면 한두 마디) */
    private void openLounge(House house, Member owner) {
        StudyRoom lounge = roomRepository.save(StudyRoom.houseCommon(house, owner));
        chatRepository.save(ChatMessage.system(lounge,
                house.getCrest() + " " + house.getLoungeName() + "에 오신 걸 환영해요. " + house.getLabel() + " 마법사만 들어올 수 있어요."));
        String[][] lines = switch (house) {
            case STAR -> new String[][] {{"hoot", "오늘 밤 별자리 보면서 같이 공부해요 🔭"}, {"sunny", "망원경 옆자리 비어 있어요!"}};
            case MOON -> new String[][] {{"luna", "달빛 서재는 오늘도 조용하네요 🌙"}, {"cocoa", "코코아 한 잔 타 왔어요 ☕"}};
            case DAWN -> new String[][] {{"peach", "벽난로 앞 소파 제가 맡아 둘게요 🔥"}};
            case FOREST -> new String[][] {{"mintie", "화분에 물 주고 왔어요. 같이 집중해요 🌿"}};
        };
        for (String[] l : lines) {
            memberRepository.findByUsername(l[0])
                    .filter(m -> m.getHouse() == house)
                    .ifPresent(m -> chatRepository.save(ChatMessage.talk(lounge, m, l[1])));
        }
        log.info("기숙사 휴게실 '{}'을 열었어요.", lounge.getTitle());
    }
}
