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
 *
 * 역할: 서버 시작 때 관리자·공용 방(대연회장·대도서관·휴게실 4·숨겨진 방 2)을 없으면 만든다.
 * 누가 부르나: 스프링 부트가 시작 직후 자동 실행(ApplicationRunner, @Order(2))
 * 누구를 부르나: MemberRepository, StudyRoomRepository, ChatMessageRepository, PasswordEncoder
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
            // 처음 만들 때의 비밀번호: 환경변수 ADMIN_PASSWORD 가 있으면 그것, 없으면 admin1234 (실서버에서는 꼭 바꾸기)
            String pw = System.getenv().getOrDefault("ADMIN_PASSWORD", "admin1234");
            Member admin = new Member("admin", encoder.encode(pw), "교장 선생님", House.STAR);
            admin.promoteToAdmin();
            log.info("관리자 계정(admin)을 만들었어요. 비밀번호는 {}", System.getenv("ADMIN_PASSWORD") != null ? "ADMIN_PASSWORD 환경변수 값" : "admin1234 (바로 바꾸세요)");
            return memberRepository.save(admin);
        });
        boolean hallExists = roomRepository.findCommonRooms().stream().anyMatch(StudyRoom::isGreatHall);
        if (!hallExists) openGreatHall(owner);
        // 기숙사 휴게실은 기숙사마다 따로 확인 (예전 DB에도 없는 것만 새로 만든다)
        for (House h : House.values()) {
            if (roomRepository.findHouseLounge(h).isEmpty()) openLounge(h, owner);
            else renameLounge(h);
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
        log.info("공용 방 '대연회장'을 열었어요.");
    }

    /** 노크턴 대도서관 + 환영 채팅 */
    private void openLibrary(Member owner) {
        StudyRoom lib = roomRepository.save(StudyRoom.grandLibrary(owner));
        chatRepository.save(ChatMessage.system(lib, "📚 대도서관의 초록 램프가 켜졌어요. 도서관에서는 작은 목소리로 이야기해요 🤫"));
        log.info("공용 방 '노크턴 대도서관'을 열었어요.");
    }

    /** 예전 DB 의 휴게실 이름을 새 기숙사 이름으로 바꾼다 (설정·인원은 그대로) */
    private void renameLounge(House house) {
        for (StudyRoom r : roomRepository.findHouseLounge(house)) {
            String title = house.getCrest() + " " + house.getLoungeName();
            if (!title.equals(r.getTitle())) {
                r.update(title, house.getLabel() + " 마법사만 들어올 수 있는 휴게실. " + house.getLounge() + "에서 모여 이야기 나눠요.",
                        r.getTheme(), r.getMaxMembers(), r.getVisibility());
                log.info("휴게실 이름을 '{}'(으)로 바꿨어요.", title);
            }
        }
    }

    /** 기숙사 휴게실 + 환영 안내 */
    private void openLounge(House house, Member owner) {
        StudyRoom lounge = roomRepository.save(StudyRoom.houseCommon(house, owner));
        chatRepository.save(ChatMessage.system(lounge,
                house.getCrest() + " " + house.getLoungeName() + "에 오신 걸 환영해요. " + house.getLabel() + " 마법사만 들어올 수 있어요."));
        log.info("기숙사 휴게실 '{}'을 열었어요.", lounge.getTitle());
    }
}
