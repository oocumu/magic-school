package com.academy.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.util.List;

/**
 * 내 지팡이. member 테이블 안에 컬럼 5개(wand_wood, wand_core, wand_length, wand_color, wand_handle)로 함께 저장된다.
 * 모든 컬럼은 비어 있을 수 있다(= 아직 부엉이 소포를 받지 않음).
 *
 * 역할: 지팡이 모양 값 묶음(@Embeddable) + 고를 수 있는 값 목록(나무·심·손잡이)과 한글 이름·설명.
 * 누가 부르나: Member(포함), OnboardingService(저장/검사), ApiResponses.LookResponse(JSON 으로 내보냄) → JS wizard.js / onboarding.js 가 그림
 * 누구를 부르나: 없음
 */
@Embeddable
public class Wand {

    /** 고를 수 있는 값 하나: 키(저장값) + 한글 이름 + 한 줄 설명 */
    public record Option(String key, String label, String desc) { }

    public static final List<Option> WOODS = List.of(
            new Option("oak", "참나무", "단단하고 믿음직해요. 오래 버티는 주문에 강해요"),
            new Option("holly", "호랑가시나무", "뾰족한 잎처럼 또렷한 집중력을 줘요"),
            new Option("ebony", "흑단", "깊은 밤처럼 묵직하고 조용한 힘"),
            new Option("willow", "버드나무", "부드럽게 휘어지며 마음을 잘 읽어요"),
            new Option("cherry", "벚나무", "가볍고 따뜻한 빛, 첫 주문을 잘 도와요"));
    public static final List<Option> CORES = List.of(
            new Option("phoenix", "불새 깃털", "다시 일어서는 용기를 품고 있어요"),
            new Option("dragon", "용의 심줄", "힘이 세고 조금 고집이 있어요"),
            new Option("unicorn", "일각수 털", "차분하고 한결같은 마음"),
            new Option("star", "별가루", "노크턴에서만 나는 반짝이는 심. 호기심이 많아요"));
    public static final List<Option> HANDLES = List.of(
            new Option("plain", "매끈한 손잡이", "단정하고 손에 착 붙어요"),
            new Option("spiral", "나선 손잡이", "빙글빙글 감긴 홈이 있어요"),
            new Option("knot", "옹이 손잡이", "나무의 마디를 그대로 살렸어요"),
            new Option("crystal", "수정 손잡이", "끝에 작은 수정이 박혀 있어요"));
    public static final List<String> COLORS = List.of(
            "#5a3b24", "#2b1d14", "#8a5a34", "#c9a477", "#3a2a5c", "#6e2a35", "#2f4d37", "#d8d2c4");
    public static final int MIN_LENGTH = 9, MAX_LENGTH = 14;

    @Column(name = "wand_wood", length = 10) private String wood;
    @Column(name = "wand_core", length = 10) private String core;
    @Column(name = "wand_length") private Integer length;      // 인치(9~14)
    @Column(name = "wand_color", length = 7) private String color;
    @Column(name = "wand_handle", length = 10) private String handle;

    protected Wand() { }

    public Wand(String wood, String core, int length, String color, String handle) {
        this.wood = wood; this.core = core; this.length = length; this.color = color; this.handle = handle;
    }

    public static boolean has(List<Option> options, String key) {
        return key != null && options.stream().anyMatch(o -> o.key().equals(key));
    }

    public static String labelOf(List<Option> options, String key) {
        return options.stream().filter(o -> o.key().equals(key)).map(Option::label).findFirst().orElse(key);
    }

    /** 값이 다 들어 있나? (Hibernate 는 컬럼이 전부 null 이면 Wand 자체를 null 로 읽는다) */
    public boolean isComplete() { return wood != null && core != null && length != null && color != null && handle != null; }

    public String getWood() { return wood; }
    public String getCore() { return core; }
    public Integer getLength() { return length; }
    public String getColor() { return color; }
    public String getHandle() { return handle; }
    public String getWoodLabel() { return labelOf(WOODS, wood); }
    public String getCoreLabel() { return labelOf(CORES, core); }
    public String getHandleLabel() { return labelOf(HANDLES, handle); }
}
