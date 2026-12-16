package com.academy.domain;

import java.util.List;

/**
 * 말하는 모자의 기숙사 배정 질문 6개 (노크턴만의 짧은 상황 질문).
 * 답마다 기숙사별 점수(별·달·새벽·숲 순서)가 숨어 있고, 이 점수는 서버에만 있다.
 * 브라우저는 질문/답 글자와 모자의 짧은 반응만 받는다(GET /api/onboarding/questions).
 *
 * 역할: 배정 질문·답·점수표(enum). 점수 합이 가장 큰 기숙사가 배정된다.
 * 누가 부르나: SortingService(점수 계산), OnboardingApiController(질문 목록 → JSON)
 * 누구를 부르나: House
 */
public enum SortingQuestion {

    LOST_CORRIDOR("입학 첫날 밤, 촛불이 하나씩 꺼지는 복도에서 길을 잃었어. 어떻게 할래?",
            a("지도에 없는 계단부터 올라가 본다. 어디로 이어질지 궁금하니까!", "오호, 모르는 길이 더 반갑다고?", 3, 0, 1, 0),
            a("잠깐 멈춰서 벽의 그림과 촛농이 흐른 방향으로 길을 추리한다", "흠, 서두르지 않는구나. 좋은 버릇이야.", 1, 3, 0, 0),
            a("나처럼 헤매는 아이를 찾아 \"같이 가자!\" 하고 손을 내민다", "혼자보다 둘이 낫지. 따뜻한 손이로군.", 0, 0, 3, 1),
            a("지나온 모퉁이마다 표시를 남기며 차근차근 되돌아간다", "한 걸음씩, 꼼꼼하게. 그것도 큰 재주란다.", 0, 1, 0, 3)),

    WHISPERING_BOOK("도서관 맨 안쪽 서가에서 자물쇠 달린 낡은 책이 작게 속삭이고 있어.",
            a("자물쇠를 여는 주문부터 찾아본다. 안에 뭐가 적혀 있을까?", "벌써 주문책을 뒤지고 있는 눈빛이군!", 3, 1, 0, 0),
            a("책이 무슨 말을 하는지 숨죽이고 끝까지 들어 본다", "귀 기울일 줄 아는 마법사는 드물지.", 0, 3, 0, 1),
            a("혹시 누가 갇혀 있는 건 아닐까? 용기를 내서 말을 걸어 본다", "떨리는데도 먼저 말을 건다… 흐음, 대담해.", 1, 0, 3, 0),
            a("제자리에 두고, 내일 사서 선생님과 같이 열어 보자고 약속한다", "약속을 지키는 아이는 책도 믿어 준단다.", 0, 1, 0, 3)),

    NIGHT_SKY("노크턴의 밤하늘에서 단 하나만 가질 수 있다면?",
            a("아직 아무도 이름 붙이지 않은 새 별", "새 별이라… 이름은 벌써 생각해 뒀니?", 3, 0, 0, 0),
            a("모든 걸 비추지만 말이 없는 둥근 달", "조용한 빛이 오래 남는 법이지.", 0, 3, 0, 0),
            a("긴 밤을 끝내고 모두를 깨우는 첫 햇살", "아침을 데려오는 아이로구나!", 0, 0, 3, 0),
            a("별빛 아래에서 조용히 자라는 숲", "뿌리가 깊으면 바람에도 흔들리지 않지.", 0, 0, 0, 3)),

    GROUP_PROJECT("친구들과 함께 하는 과제에서 너는 주로 어떤 역할이야?",
            a("엉뚱하지만 반짝이는 아이디어를 잔뜩 던지는 사람", "아이디어 주머니가 꽤 무겁겠는걸?", 3, 0, 1, 0),
            a("모두의 말을 듣고 핵심을 한 줄로 정리하는 사람", "흐음, 생각을 다듬는 손이 섬세해.", 0, 3, 0, 1),
            a("망설이는 친구 대신 \"내가 발표할게!\" 하고 손드는 사람", "먼저 손드는 용기, 내 챙이 다 떨리는구나.", 0, 0, 3, 1),
            a("마감 전날까지 빈 곳을 묵묵히 채워 넣는 사람", "티 나지 않게 다 해내는 타입이로군.", 0, 1, 0, 3)),

    BUBBLING_CAULDRON("물약 수업 중, 가마솥이 갑자기 보글보글 넘치기 시작했어!",
            a("오, 왜 이런 색이 나지? 일단 관찰하고 적어 둔다", "넘치는 솥 앞에서 메모라니, 못 말려!", 3, 1, 0, 0),
            a("방금 넣은 재료를 되짚어서 원인부터 차분히 찾는다", "원인을 찾는 눈, 아주 침착해.", 0, 3, 0, 1),
            a("옆 친구를 뒤로 물리고 재빨리 뚜껑부터 덮는다", "친구부터 지키는구나. 멋진 반사신경이야.", 0, 0, 3, 1),
            a("넘친 걸 함께 닦고, 처음부터 천천히 다시 끓인다", "다시 시작할 줄 아는 마음, 귀하단다.", 0, 0, 1, 3)),

    GRADUATION("언젠가 졸업하는 날, 친구들이 너를 어떻게 기억하면 좋겠어?",
            a("늘 새로운 걸 보여 주던 아이", "", 3, 0, 0, 0),
            a("고민을 말하면 조용히 답을 찾아 주던 아이", "", 0, 3, 0, 0),
            a("힘들 때 제일 먼저 달려와 주던 아이", "", 0, 0, 3, 0),
            a("언제 찾아가도 그 자리에 있어 주던 아이", "", 0, 0, 0, 3));

    /** 답 하나: 글자, 모자의 짧은 반응, 기숙사별 점수(STAR, MOON, DAWN, FOREST) */
    public record Answer(String text, String reaction, int star, int moon, int dawn, int forest) {
        public int weight(House h) {
            return switch (h) {
                case STAR -> star;
                case MOON -> moon;
                case DAWN -> dawn;
                case FOREST -> forest;
            };
        }
    }

    private static Answer a(String text, String reaction, int star, int moon, int dawn, int forest) {
        return new Answer(text, reaction, star, moon, dawn, forest);
    }

    private final String prompt;
    private final List<Answer> answers;

    SortingQuestion(String prompt, Answer... answers) {
        this.prompt = prompt;
        this.answers = List.of(answers);
    }

    public String getPrompt() { return prompt; }
    public List<Answer> getAnswers() { return answers; }
}
