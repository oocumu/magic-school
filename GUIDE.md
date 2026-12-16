# 노크턴 (Nocturne) 프로젝트 가이드

밤의 고딕 마법 학교 컨셉의, 함께 모여 각자 집중하는 온라인 자습 사이트예요. 자습실에 들어가면 픽셀 3D 방에 다른 사람들이 책상에 앉아 있고, 집중 타이머와 입장·퇴장 기록이 쌓이면 별도의 통계 프로그램이 이 기록을 가공해서 DB에 저장해요.

이 문서는 Eclipse에서 프로젝트를 열고 실행하는 방법, 어떤 파일이 어느 경로에 왜 있는지, 요청이 어떤 순서로 흐르는지, 발표 때 무엇을 보여 주면 되는지를 정리한 것이에요.

## 0-0000. v10 (2026-12-16, 가장 최근, 먼저 읽기)

> 코드 파일마다 역할·누가 부르나·누구를 부르나는 **CODE-MAP.md**, 요청이 어떤 파일을 거쳐 흐르는지는 **FLOW.md** (그림 포함)에 정리했어요. 각 Java 클래스 맨 위 주석에도 같은 세 줄이 있어요.

| 기능 | 파일 | 한 줄 설명 |
|---|---|---|
| 추천 코드로만 가입 | `domain/SignupCode`, `service/SignupCodeService`, `web/AdminPageController`, `templates/admin/codes.html` | 관리자가 `/admin/codes`에서 코드(NOC-XXXXXX, 횟수·기한)를 만들고, 가입할 때 그 코드를 한 번 사용 처리해요. |
| 내 정보·비밀번호 | `web/AccountController`, `service/AccountService`, `templates/me/account.html`, `me/password.html` | 이메일 변경, 비밀번호 변경(현재 비밀번호 확인 + BCrypt). |
| 관리자 회원 관리 | `web/AdminMemberController`, `templates/admin/members.html`, `service/MailService` | 임시 비밀번호 발급 → 메일 발송(메일 설정이 없으면 관리자 화면에 한 번만 표시) → 그 회원은 로그인하자마자 비밀번호 변경 화면으로 강제 이동(`config/PasswordChangeInterceptor`). |
| 비밀번호 재설정 링크 | `web/PasswordResetController`, `service/PasswordResetService`, `domain/PasswordResetToken` | 실전 방식: 본인이 `/password/forgot`에서 요청 → 30분짜리 1회용 링크를 메일로. 토큰은 SHA-256 해시로만 저장, 계정이 있든 없든 같은 안내 문구(계정 추측 방지). |
| 입학식 | `web/OnboardingPageController`, `api/OnboardingApiController`, `service/SortingService`, `service/OnboardingService`, `config/OnboardingInterceptor`, `static/js/onboarding.js`, `templates/welcome/*` | 가입 → `/welcome/character` 캐릭터 만들기(무채색 교복) → `/welcome/sorting` 말하는 모자와 6문항 대화(점수 계산은 서버) → 교복이 기숙사 색으로 반짝 변신 → 부엉이가 소포를 떨궈 줌 → `/welcome/wand` 지팡이 고르기 → 성으로. |
| 지팡이 | `domain/Wand`(@Embeddable), `/me/wand` | 나무·심·길이·색·손잡이를 member 테이블에 저장, 성과 방의 캐릭터가 손에 들어요. |
| 새 캐릭터 | `static/js/wizard.js`, `domain/AvatarLook`(sparkle, blush) | 큰 머리 복셀 치비. 눈 반짝임·볼터치를 꾸미기에서 켜고 끌 수 있어요. |
| 소리 | `static/js/sound.js` | 음악 파일 없이 Web Audio로 합성한 클릭 "딸깍" + 신비로운 배경 음악. 위쪽 🎵/🔔 버튼으로 켜고 끔(브라우저에 저장). |
| 기숙사 이름 | `domain/House`, `domain/RoomTheme` | 아스트렐(astrum, 별)·루나리스(luna, 달)·오렐리아(aurora, 새벽)·실바린(silva, 숲). |
| 시연 데이터 끔 | `application.yml` `academy.demo.enabled: ${DEMO_ENABLED:false}` | 이제 기본은 빈 학교(관리자 admin / admin1234 하나 + 공용 방). 발표용 가짜 기록이 필요하면 `DEMO_ENABLED=true`로 실행하고 DB를 지운 뒤 다시 켜요. |
| 홈 화면 | `templates/index.html`, `static/css/style.css` | 정보 전달 위주로 정리: 제목·한 줄 설명·등교하기 → 3단계 시작법 → 성 안내도 → 조작법. |

### 발표 질문 대비 (v10)
- **"임시 비밀번호를 관리자가 보내는 게 안전한가?"** 관리자가 비밀번호를 알게 되는 단점이 있어서, 실제 서비스에서 쓰는 **본인 요청 재설정 링크**도 같이 만들었어요. 임시 비밀번호는 로그인 직후 바꾸도록 강제하고, 비밀번호·토큰은 로그에 남기지 않아요.
- **"기숙사 점수는 왜 서버에서?"** 브라우저에서 계산하면 개발자 도구로 결과를 바꿀 수 있어서, 질문만 내려 주고 가중치는 `SortingService`에만 있어요.
- **"배정 전 회원이 다른 화면에 들어가면?"** `OnboardingInterceptor`가 지금 단계로 돌려보내고, API는 403 JSON을 돌려줘요.

## 0-000. v6~v9 + 제출 전 점검

> **이전 버전의 `data/academy.db`를 쓰고 있었다면 지우고 다시 실행하세요.** 새 테이블(`alchemy_log`, `inventory`, `secret_discovery`, `daily_alchemy_stat`)과 새 방(대도서관)이 들어가요. 제출 zip 안의 DB는 이미 새로 만든 것이에요.

### 새로 생긴 것 한눈에 보기
| 기능 | 주요 파일 | 설명 |
|---|---|---|
| 학교 안내 → 등교하기 | `templates/index.html`, `web/CastlePageController` | 메인 페이지는 사이트 안내만. "🏰 등교하기"(`/castle`)를 누르면 로그인 후 성 현관 홀에서 시작해요. |
| 하교하기 확인 창 | `templates/fragments/layout.html` 아래쪽 `logout-modal` | 바로 로그아웃하지 않고 "로그인된 계정에서 로그아웃해요" 창을 띄운 뒤 "예"를 눌러야 `POST /logout`. |
| 안뜰 · 금지된 숲 채집 | `static/js/castle.js`, `domain/GatherSpotType`, `service/GatherCooldowns` | 약초·버섯·달빛꽃 등 채집 장소. 한 번 캐면 장소마다 다시 자랄 때까지 기다려야 해요(서버가 쿨타임 검사 → 429). |
| 물약 교실 가마솥 | `static/js/alchemy.js`, `service/AlchemyService`, `domain/AlchemyRecipe` | 조합서에서 고르고 3D 가마솥 앞에서 재료를 순서대로 넣고 젓기. 젓기 점수(0~100)로 완벽/좋음/평범/실패 등급, 완벽이면 2병. |
| 부엉이 상점 · 골드 | `alchemy.js`, `AlchemyService.sell/buy`, `Member.coins` | 물약을 팔아 골드를 벌고, 귀한 재료를 사요. 모든 행동은 `alchemy_log`에 한 줄씩 남아요(통계 원본). |
| 노크턴 대도서관 | `config/CommonRoomInitializer`(방 생성), `castle.js`, `room3d.js`의 `GRAND_LIBRARY` | 높은 책장 사이 열람석에서 공부하는 공용 방. 철문 너머 **열람 제한 구역**은 7번째 비밀이에요. |
| 노트북 조작 최적화 | `castle.js`, `alchemy.js` | 마우스 없이 `WASD` 걷기, `←→` 시점, `Tab` 대상 고르기, `E` 상호작용, `B` 가방, `M` 지도, `H` 도움말. |
| 줄바꿈 정리 | `static/css/typography.css` | 한국어 `word-break: keep-all`, 버튼·라벨은 `white-space: nowrap` → 단어 중간이나 버튼 글자가 두 줄로 쪼개지지 않아요. |
| 다국어 확대 | `messages*.properties`, `layout.html`, `index.html`, `castle.html`, `alchemy.js` | 사이드바·안내 페이지·성 화면 버튼·하교 창·물약 창까지 English로 바뀌어요. JS 문구는 `castle.html`이 `window.I18N`에 넣어 줘요. |
| 물약 경제 통계 | `domain/DailyAlchemyStat`, `stats/StatsAggregator`, `templates/stats/index.html` | 통계 프로그램이 공방 로그를 가공해 `daily_alchemy_stat`에 저장 → 통계 화면 "⚗️ 물약 경제"(채집·조합·골드 합계, 조합왕, 가장 많이 캔 재료). |

### 제출 전 점검에서 고친 것 (채점 대비)
| 항목 | 고친 내용 |
|---|---|
| 3계층 | 컨트롤러는 서비스만 불러요. 머리줄 정보(`web/NavModelAdvice`)도 저장소 대신 `MemberService.find` 사용. |
| 검증 | 물약 API 요청도 DTO + Bean Validation: `dto/ApiRequests`의 `GatherRequest`(장소 형식 `FOREST_MUSHROOM#3`), `BrewRequest`(점수 0~100), `TradeRequest`(1~999개) + `@Valid`. |
| 예외 처리 | 쿨타임은 `CooldownException`(→ `BusinessException(429)`) 하나로, `ApiExceptionHandler`가 429 + `Retry-After` 헤더 + `retryAfterSec`. 깨진 JSON·타입 오류 400, 잘못된 메서드 405도 같은 JSON 모양. |
| 로그 | 채집/조합/판매/구매/비밀 발견/대도서관 생성 모두 `log.info` → `logs/academy.log` |
| 보안 | 업로드 차단 확장자에 `svg`, `xhtml`, `mjs`, `ps1`, `vbs` 추가. 숨은 방은 비밀을 찾은 사람만, 휴게실은 같은 기숙사만(403). |
| 테스트 | `src/test/java/com/academy/api/ApiErrorPathTest` (401·403(CSRF)·400·429·404, 비밀의 방 접근, 휴게실 접근, 대도서관 생성) 추가. 전체 **28개 통과**. |
| 시연 데이터 | 시연 계정마다 14일치 물약 공방 기록·골드·가방, `luna`는 성의 비밀 3개를 이미 찾은 상태. |

### v6~v9 REST API 추가분
| 메서드 | 주소 | 동작 | 성공 / 실패 코드 |
|---|---|---|---|
| GET | `/api/castle` | 성의 문 목록(방별 인원·집중 중·잠김 여부) + 내가 찾은 비밀 | 200 |
| GET | `/api/castle/secrets` | 내가 찾은 비밀 목록 | 200 |
| POST | `/api/castle/secrets/{key}` | 비밀 발견 기록 | 처음 201 / 이미 찾음 200 / 없는 비밀 404 |
| GET | `/api/alchemy/me` | 내 골드 · 가방 · 조합법(만들 수 있는지) | 200 |
| POST | `/api/alchemy/gather` | 채집 `{ "spot": "FOREST_MUSHROOM#3" }` | 200 / 형식 오류 400 / 쿨타임 429 |
| POST | `/api/alchemy/brew` | 조합 `{ "recipe": "SLEEP_POTION", "quality": 87 }` | 200 / 재료 부족 400 |
| POST | `/api/alchemy/sell` | 판매 `{ "item": "SLEEP_POTION", "qty": 2 }` | 200 / 개수 부족 400 |
| GET | `/api/alchemy/shop` | 상점 물건과 가격 | 200 |
| POST | `/api/alchemy/buy` | 구매 `{ "item": "DRAGON_SCALE", "qty": 1 }` | 200 / 골드 부족 400 |
| GET / POST | `/api/rooms/{roomId}/chat` | 채팅 목록 / 보내기 | 200 / 201, 도배 429 |
| GET / PUT | `/api/rooms/{roomId}/positions`, `/positions/me` | 방 안 캐릭터 위치 / 내 위치 | 200 / 204 |
| PUT | `/api/rooms/{roomId}/presence/status` | 자리비움 켜고 끄기 | 204 |

쿨타임 실패 응답 예:
```json
{ "status": 429, "error": "Too Many Requests", "message": "아직 자라는 중이에요 (41초)", "fieldErrors": {}, "retryAfterSec": 41, "timestamp": "..." }
```

### 발표 질문 대비 (v6~v9)
- **"골드를 조작할 수 있나요?"** 가격·등급·쿨타임 계산은 전부 서버(`AlchemyService`)에서 해요. 브라우저는 장소 id와 젓기 점수만 보내고, 점수도 0~100으로 검증해요.
- **"쿨타임은 어디에 저장?"** 서버 메모리(`GatherCooldowns`, 회원×장소). 서버를 다시 켜면 초기화되는데, 채집은 가벼운 놀이라 DB에 남길 필요가 없다고 판단했어요. 대신 채집 기록 자체는 `alchemy_log`에 남아 통계로 가공돼요.
- **"물약 기능이 채점과 무슨 관계?"** 새 원본 데이터(`alchemy_log`, `secret_discovery`) → 통계 프로그램이 `daily_alchemy_stat`으로 가공 → 통계 화면. 데이터 구성 프로그램의 범위를 넓힌 예시예요.
- **"영어로 바꾸면 JS 문구는?"** 서버가 `castle.html`을 그릴 때 `messages_en.properties` 값을 `window.I18N`에 넣고, `alchemy.js`는 그 값을 써요(없으면 한국어 기본값).

---

## 0-00. v5에서 바뀐 것

| 바뀐 것 | 파일 | 설명 |
|---|---|---|
| 성 전체를 돌 고딕으로 | `static/js/castle.js`, `static/css/castle.css` | 나무·블록 느낌 대신 밝은 석회암 벽(직접 그린 픽셀 텍스처), 갈비뼈 모양 아치 천장, 묶음 기둥, 장식 아치, 스테인드글라스 창과 빛줄기, 철제 샹들리에, 돌 화로, 석상, 금테 초상화. 화면은 1/2.6 해상도로 그린 뒤 픽셀 그대로 키워서 "픽셀 게임" 느낌을 유지해요. 가까운 불빛 8개만 켜서 느려지지 않게 했어요. |
| 카메라·화면 표시 | `castle.js`, `castle.css` | 어깨 너머 시점이라 복도 천장과 깊이가 보여요. 휠로 멀리 빼면 위에서 내려다보는 시점. 왼쪽 아래 동그란 미니맵(N 표시, 지금 있는 곳 이름), 문·물건 위에 "[E] 들어가기 · 이름 🧙N" 안내가 떠요. |
| 문 클릭하면 바로 입장 | `castle.js` | 문(이나 이름표)을 클릭하면 캐릭터가 걸어가서(멀면 화면 전환) 문이 열리고 들어가요. 잠긴 문은 이유가 적힌 창이 흔들리며 떠요. 탑 꼭대기 ↔ 7층 아치도 클릭하면 바로 건너가요. |
| 움직이는 계단탑 (대계단 탑) | `castle.js` | 대계단 복도의 아치로 들어가면 초상화 수백 점이 걸린 높은 계단탑. 돌계단 두 개가 천천히 돌며 층과 층을 이어 줘요. 계단에 올라타면 같이 돌아가고, 꼭대기 아치는 7층 복도(필요의 방)로 이어져요. |
| 천문탑은 나선 계단으로 | `castle.js` | 문 대신 별빛이 쏟아지는 나선 계단. 가까이 가면 안내와 인원 창이 뜨고, 계단을 클릭(또는 E)하면 올라가서 관측탑 방으로 들어가요. |
| 방 안도 돌 질감 | `static/js/room3d.js` | 대연회장·도서관·온실·물약실 벽을 석회암으로, 기둥·아치 창·샹들리에·화로를 더했어요. 나무는 가구에만. |
| 픽셀 마우스 커서 | `static/images/cursors/*.png`, `style.css` 끝 "커서" 부분 | 금빛 화살표, 클릭할 곳은 반짝이는 지팡이, 끌 때는 장갑, 잠긴 곳은 자물쇠. CSS 변수(`--cur-pointer` 등)로 정의해서 JS도 `style.cursor = 'var(--cur-pointer)'`로 같은 커서를 써요. |

> 숨은 비밀 표에서 **🌀 움직이는 계단**은 이제 "대계단 탑에서 돌아가는 계단에 올라타기"로 찾아요. **🚪 필요의 방**이 있는 7층 복도는 대계단 탑 꼭대기 아치로만 갈 수 있어요.

---

## 0-0. v4에서 새로 생긴 것 (먼저 읽기)

> **반드시 이전 `data/academy.db`를 지우고 다시 실행하세요.** 방 테마 목록이 바뀌었는데, SQLite 테이블에 이전 테마 목록 제약(check)이 남아 있으면 휴게실·비밀의 방을 저장하지 못해요.

### 한눈에 보기
| 기능 | 주요 파일 | 설명 |
|---|---|---|
| 기숙사 고르고 가입 | `domain/House`, `templates/auth/signup.html`, `static/css/house.css` | 가입 화면에서 문장·설명·휴게실 미리보기가 있는 카드 4장 중 하나를 골라요 (⭐별빛 · 🌙달빛 · 🌅새벽 · 🌿숲빛). |
| 기숙사 휴게실 4곳 | `domain/RoomTheme`(`*_COMMON`), `domain/StudyRoom`(`house` 칸), `config/CommonRoomInitializer`, `service/RoomService.canAccess` | 서버를 켤 때 없으면 자동으로 만들어요. **자기 기숙사 사람(과 관리자)만** 들어갈 수 있어요. 다른 사람은 403 "다른 기숙사의 휴게실이에요. 문이 열리지 않아요 🔒". `/rooms/lounge`는 내 휴게실로 바로 보내 줘요. |
| 휴게실 3D | `static/js/room3d.js` (`buildCommonRoom`) | 공통: 큰 벽난로(불빛이 일렁임), 소파·안락의자·공부 탁자(모두 클릭하면 앉기), 기숙사 깃발. 별빛 = 남색 벽, 금빛 별 천장, 망원경·혼천의 / 달빛 = 커다란 달이 보이는 아치 창, 책장, 푸른 벨벳 / 새벽 = 진홍색, 가장 큰 벽난로, 태피스트리, 해 뜨는 둥근 창 / 숲빛 = 나무 기둥·뿌리, 화분과 덩굴, 둥근 창. |
| **성 탐험 (하나로 이어진 성)** | `web/CastlePageController`, `api/CastleApiController`, `service/CastleService`, `templates/castle.html`, `static/js/castle.js`, `static/css/castle.css` | 로그인하면 `/castle`로 와요. 현관 홀 → 중앙 복도 → 대계단 복도. 북쪽에 대연회장 큰 문, 서쪽·동쪽 복도에 기숙사 휴게실 문, 교실 복도에 사용자들이 만든 방 문(방이 늘면 복도도 길어져요), 천문탑, 7층 복도, 화장실. |
| 문 앞 인원 보기 | `castle.js` + `GET /api/castle` | 문 가까이 가면 창이 떠서 방 이름·안에 있는 사람 수·집중 중인 사람 수·정원·잠긴 이유를 보여 줘요. **E** 또는 "들어가기"로 입장. 10초마다 인원을 새로 받아요. |
| 성 지도 | `castle.js` | **M** 키나 🗺 버튼 → 양피지 지도(내 위치, 방별 인원, 찾은 비밀). 왼쪽 아래 작은 미니맵도 있어요. |
| 방에서 나가면 문 앞으로 | `rooms/detail.html` | 방의 "나가기" → `/castle?from=방번호` → 그 방 문 앞에서 다시 시작해요. |
| 진짜 탑 같은 관측탑 | `room3d.js` (`OBSERVATORY`) | 지붕 없는 둥근 탑 꼭대기. 성가퀴 너머로 별이 수놓인 밤하늘·은하수·달·별똥별, 아래로 구름 바다와 성 첨탑이 보여요. |
| 숨은 방·이스터에그 | `domain/CastleSecret`, `domain/SecretDiscovery`, `repository/SecretDiscoveryRepository` | 아래 표 참고. 찾은 기록은 DB(`secret_discovery`)에 사람마다 저장되고, 비밀의 방이나 필요의 방을 찾으면 "비밀 탐험가" 칭호를 받아요. |
| 새 화면 디자인 | `templates/fragments/layout.html`, `static/css/style.css`, `static/js/common.js` | 왼쪽 메뉴(성 탐험·자습실·내 휴게실·하루 표·통계·마법 노트·꾸미기, 아래에 오늘의 팁), 위쪽 인사말 + 날짜·시계 + 내 캐릭터, 둥근 카드와 표. 마이페이지는 대시보드(오늘의 집중, 주간 목표 진행 막대, 10분 표, 내 휴게실 카드 등). |
| 방 화면 정리 | `rooms/detail.html`, `static/js/room.js` | 아래 "함께하는 마법사" 줄을 지웠어요 (위쪽 "🧙 N명" 버튼을 누르면 작은 창으로 보여요). 오른쪽 "마법 노트" 창은 ✕로 접을 수 있고, 아래 모래시계 창은 －로 접혀요. 단축키 **F** 시작/멈춤, **Z** 자리비움. 1024~1920 화면 크기에서 버튼이 넘치거나 가려지지 않는지 확인했어요. |

### 숨은 비밀 6가지 (발표 때 하나쯤 직접 찾아 보여 주면 좋아요)
| 비밀 | 찾는 법 | 결과 |
|---|---|---|
| 🐍 비밀의 방 | 화장실 가운데 세면대(작은 초록 뱀이 빛나요)를 **두 번 클릭** | 화장실 동쪽 벽에 문이 생기고 비밀의 방에 들어갈 수 있어요 |
| 🚪 필요의 방 | (대계단 탑 꼭대기 아치로 가는) 7층 복도 가운데 태피스트리 맞은편 빈 벽 앞을 **30초 안에 세 번 오가기** | 반짝이며 문이 나타나요 |
| 👻 훌쩍이는 유령 | 화장실 마지막 칸으로 다가가기 | 유령 등장 |
| 🖼️ 말하는 초상화 | 중앙 복도 동쪽 벽의 "Zzz…" 초상화 클릭 | 초상화가 깨어나요 |
| 🐈‍⬛ 갑옷 뒤의 고양이 | 동쪽 복도 남쪽 갑옷 뒤로 걸어가기 | 고양이 발견 |
| 🌀 움직이는 계단 | 대계단 복도 아치 → 대계단 탑에서 돌아가는 계단에 올라타기 | 계단과 함께 빙글 돌아요 |

비밀의 방(`SECRET_CHAMBER`)과 필요의 방(`REQUIREMENT`)은 실제 자습실이라 채팅·타이머가 다 돼요. **찾기 전에는** 주소를 직접 쳐도 403이에요 (`RoomService.canAccess`에서 `SecretDiscovery`를 확인).

### v4 REST API 추가분
| 메서드 | 주소 | 하는 일 | 응답 |
|---|---|---|---|
| GET | `/api/castle` | 성의 모든 문: 방 번호·이름·테마·기숙사·인원·집중 인원·정원·잠김 여부와 이유 + 내가 찾은 비밀 | 200 |
| GET | `/api/castle/secrets` | 내가 찾은 비밀 목록 | 200 |
| POST | `/api/castle/secrets/{key}` | 비밀 찾음 기록 (`CHAMBER`, `REQUIREMENT`, `TOILET_GHOST`, `PORTRAIT`, `BLACK_CAT`, `MOVING_STAIR`) | 201 처음 / 200 이미 찾음 / 404 없는 키 |
| GET | `/rooms/lounge` (화면) | 내 기숙사 휴게실로 이동 | 302 |
| GET | `/castle?from={id}` (화면) | 성 탐험, 그 방 문 앞에서 시작 | 200 |

방 정보 JSON(`RoomResponse`)에 `house`, `houseLabel`이 추가됐어요 (일반 방은 null).

### 발표 질문 대비 (v4)
- **"성 지도는 어떻게 만들었나?"** `castle.js` 안에 복도·방 배치 데이터가 하나 있고, 그 데이터로 3D 벽(Three.js)과 2D 지도(canvas)를 둘 다 그려요. 문 목록만 서버(`/api/castle`)에서 받아서, 사용자가 만든 방이 늘어나면 교실 복도에 문이 자동으로 붙어요.
- **"다른 기숙사 휴게실을 주소로 들어가면?"** 화면·입장·채팅·할 일·파일 API가 모두 `RoomService.getAccessible`을 거쳐서 한 곳에서 403으로 막혀요.
- **"비밀을 API로 그냥 찾으면?"** 찾기 조건(세면대 두 번, 벽 세 번)은 브라우저에서 확인하는 놀이 요소라, 마음먹으면 API를 직접 부를 수 있어요. 점수나 돈이 걸린 기능이 아니라서 재미 요소로 두었다고 설명하면 돼요.

---

## 0-1. v3에서 새로 생긴 것

> 채팅 테이블(`chat_message`)이 새로 생겼어요. 이전 `data/academy.db`가 있다면 지우고 다시 실행하는 게 깔끔해요.

| 기능 | 파일 | 설명 |
|---|---|---|
| 방 채팅 | `domain/ChatMessage`, `domain/ChatType`, `repository/ChatMessageRepository`, `service/ChatService`, `api/ChatApiController` | 방마다 대화가 DB에 저장돼요. `TALK`(사람이 쓴 말)와 `SYSTEM`(입장·퇴장·자리비움·집중 시작 알림) 두 종류. |
| 도배 방지 | `service/ChatFloodGuard` (+ 테스트 `ChatFloodGuardTest`) | 한 사람이 10초에 5개까지만 보낼 수 있어요. 넘으면 429. |
| 채팅 화면 | `templates/rooms/detail.html`, `static/js/room.js` | 오른쪽 탭의 "채팅". 2초마다 `after=마지막번호`로 새 글만 받아요. Enter로 전송, 이모지 버튼, "대화만" 필터, 다른 탭에 있을 때 안 읽은 개수 표시. |
| 말풍선 | `static/js/room3d.js` | 새 채팅이 오면 `chat-bubble` 이벤트 → 그 사람 머리 위에 말풍선이 잠깐 떠요. |
| 캐릭터 중심 카메라 | `room3d.js` | 카메라가 항상 내 캐릭터를 화면 가운데에 두고 부드럽게 따라가요. 확대/축소는 거리만 바뀌어서 확대해도 내 캐릭터가 가운데에 있어요. 화면 오른쪽 위 ＋/－/⌖ 버튼(⌖ = 원래 시점). |
| 의자에 앉기 | `room3d.js`, `PositionStore`, `api/PresenceApiController` | 의자·벤치에 마우스를 올리면 고리가 표시되고, 누르면 걸어가서 앉아요. WASD로 움직이면 일어나요. 앉은 상태(`sitting`)도 위치와 함께 서버에 보내서 다른 사람 화면에도 앉아 보여요. |
| 게임형 화면 배치 | `detail.html`, `static/css/style.css` | 위: 방 이름·시계·인원·내 상태·초대/나가기. 가운데: 3D 방. 아래: 타이머·종류·하는 일. 오른쪽: 채팅/할 일/자료실/정보 탭. 이름표 아래에 "코딩 집중 중" 같은 상태 줄. |

### v3 REST API 추가분

| 메서드 | 주소 | 하는 일 | 응답 |
|---|---|---|---|
| GET | `/api/rooms/{id}/chat?after=번호` | 그 번호 다음 채팅만 (없거나 0이면 최근 50개) | 200 |
| POST | `/api/rooms/{id}/chat` `{"content":"..."}` | 채팅 보내기 (1~200자) | 201 / 400 내용 오류 / 409 방에 없음 / 429 너무 빠름 |
| PUT | `/api/rooms/{id}/positions/me` | 위치 + `sitting` 저장 (기존 API에 필드 추가) | 204 |

### 발표 질문 대비 (v3)
- **"왜 웹소켓이 아니라 2초 폴링?"** 수업에서 배운 REST만으로 만들 수 있고, `after=` 덕분에 새 글이 없으면 빈 배열만 와서 가벼워요.
- **"채팅에 HTML을 넣으면?"** 화면에 넣을 때 `esc()`로 특수문자를 바꿔서 스크립트가 실행되지 않아요(XSS 방지).
- **"도배는?"** `ChatFloodGuard`가 사람마다 최근 전송 시각을 기억해서 10초 5개를 넘으면 `ChatService`가 `BusinessException(429)`을 던지고 → 전역 예외 처리기가 429 JSON으로 바꿔요.

---

## 0. v2에서 새로 생긴 것 (먼저 읽기)

> **이전 버전을 실행한 적이 있다면** 서버를 끄고 `data/academy.db`를 지운 뒤 다시 실행하세요. 테이블 구조가 바뀌었어요.

| 기능 | 화면/사용법 | 주요 파일 |
|---|---|---|
| 하는 일 종류 | 타이머·하는 일 카드에서 공부/코딩/독서/과제/창작/기타 선택 | `domain/TaskCategory.java` |
| 자리비움 | 자습실 💤 자리비움 버튼. 켜면 타이머가 멈추고, 그 시간은 하루 표와 머문 시간에서 빠짐 | `domain/AwayPeriod.java`, `PresenceService.changeStatus` |
| 10분 단위 하루 표 | 내 마법 노트 → 24시간 × 6칸(144칸), 종류별 색. 날짜 선택, 그림(PNG)으로 저장 | `stats/TimetableBuilder.java`, `service/TimetableService.java`, `static/js/timetable.js` |
| 하루 표 공유 | "저장·공유" → 링크(`/timetables/{코드}`)가 복사됨. 상단 **하루 표 게시판**에서 친구들 표 보기·응원 | `domain/SharedTimetable.java`, `api/TimetableApiController`, `web/TimetablePageController`, `templates/timetables/` |
| 방 초대장 | 자습실 상단 💌 초대장 만들기 → 링크 복사. 받은 사람은 비공개 방에도 들어올 수 있음 | `domain/RoomInvite.java`, `domain/RoomMember.java`, `service/InviteService`, `templates/invites/detail.html` |
| 비공개 방 | 방 만들기에서 공개/비공개 선택. 비공개 방은 목록에 안 보이고 초대장으로만 입장 | `domain/RoomVisibility.java`, `RoomService.canAccess` |
| 캐릭터 꾸미기 | 내 마법 노트 → 🧙 캐릭터 꾸미기. 모자/머리/눈/소품/색, 미리보기를 돌려 볼 수 있음 | `domain/AvatarLook.java`(@Embeddable), `dto/AvatarForm`, `templates/me/avatar.html`, `static/js/avatar-editor.js` |
| 걸어 다니기 | 자습실에서 WASD/방향키 또는 바닥 클릭. 걷는 방향으로 몸을 돌려서 얼굴이 보임. 타이머를 켜면 가까운 자리에 앉음 | `static/js/wizard.js`, `static/js/room3d.js`, `service/PositionStore` |
| 대연회장 | 모두가 함께 있는 공용 방(최대 100명). 긴 식탁 4줄, 떠다니는 촛불 수백 개, 별이 보이는 마법 천장, 기숙사 깃발, 교수석 | `config/CommonRoomInitializer.java`, `room3d.js`의 GREAT_HALL 장면 |
| 고딕 디자인 | 어두운 돌벽·떡갈나무·버건디·병록색·황동 톤, 촛불 조명 | `static/css/style.css`, `static/images/` |

### v2 REST API 추가분
| 메서드 | 주소 | 동작 |
|---|---|---|
| PUT | `/api/rooms/{id}/presence/status` | `{"status":"AWAY"}` 자리비움 / `{"status":"ACTIVE"}` 복귀 |
| GET / PUT | `/api/rooms/{id}/positions`, `/api/rooms/{id}/positions/me` | 캐릭터 위치 조회 / 내 위치 보내기 (메모리에만 저장, 1초마다) |
| GET | `/api/members/me/timetable?date=2026-12-06` | 그날의 10분 표 (원본 기록으로 바로 계산) |
| GET / POST | `/api/timetables` | 공유된 표 목록 / 내 표 공유하기 (201) |
| GET / DELETE | `/api/timetables/{code}` | 공유 표 보기 / 지우기 (204) |
| POST | `/api/timetables/{code}/cheers` | 공유 표에 응원 |
| GET / POST | `/api/rooms/{id}/invites` | 초대장 목록(방장) / 만들기 (201, 7일 유효) |
| DELETE | `/api/invites/{code}` | 초대장 취소 (204) |

화면 주소: `/me/avatar`(GET 폼, PUT 저장), `/timetables`, `/timetables/{code}`(로그인 없이도 보기 가능), `/invites/{code}`(초대장), `/invites/{code}/login`(비회원 → 로그인 후 초대장으로 복귀), `POST /invites/{code}/accept`(초대 받기 → 방으로 이동).

### 10분 표가 만들어지는 규칙 (발표 질문 대비)
`TimetableBuilder`가 하루를 10분 칸 144개로 나누고, 칸마다 **종류별 집중 시간**과 **자리에 있던 시간(방문 시간 − 자리비움 − 집중)**을 초 단위로 더해요. 가장 큰 값이 5분(300초) 이상이면 그 종류의 글자(S/C/R/A/V/E)나 '.'(방에서 쉬는 중)를 넣고, 아니면 '-'(기록 없음)를 넣어요. 자리비움 시간은 어디에도 더하지 않아서 표에 나오지 않아요. 결과는 144글자 문자열로 `daily_timetable` 테이블에 저장되고(통계 프로그램이 10분마다), 공유할 때는 그 순간의 문자열을 `shared_timetable`에 복사(스냅샷)해요. 단위 테스트: `TimetableBuilderTest`.

---

## 1. Eclipse에서 열고 실행하기

### 준비물
- **JDK 17 이상** (21도 됩니다)
- **Eclipse IDE for Enterprise Java** 또는 **Spring Tools(STS)**. 일반 Eclipse라면 Help → Eclipse Marketplace에서 "Spring Tools"를 설치하면 편해요(없어도 실행은 됩니다).
- 인터넷 연결 (처음 import할 때 Maven이 라이브러리를 내려받아요)

### 프로젝트 가져오기 (import)
1. `magic-academy.zip`을 원하는 곳에 압축 풉니다. (예: `C:\workspace\magic-academy`)
2. Eclipse 메뉴 **File → Import… → Maven → Existing Maven Projects → Next**
3. Root Directory에 압축 푼 `magic-academy` 폴더를 고르고, `pom.xml`이 체크된 상태로 **Finish**
4. 오른쪽 아래 진행 표시줄이 끝날 때까지 기다려요(라이브러리 다운로드). 빨간 X가 남아 있으면 프로젝트 우클릭 → **Maven → Update Project…(Alt+F5)** → OK

### 실행하기
- `src/main/java/com/academy/AcademyApplication.java` 우클릭 → **Run As → Spring Boot App** (STS가 없으면 **Java Application**)
- Console에 `Started AcademyApplication`이 보이면 브라우저에서 **http://localhost:8080** 접속

### 시연 계정
| 아이디 | 비밀번호 | 설명 |
|---|---|---|
| `admin` | `admin1234` | 관리자 (추천 코드·회원 관리·통계 즉시 재가공). **처음 로그인하면 비밀번호부터 바꾸세요.** |

> v10부터 시연용 가짜 회원(luna, hoot …)은 기본으로 만들지 않아요. 필요하면 `DEMO_ENABLED=true` 환경변수(또는 application.yml의 `academy.demo.enabled: true`)로 켜고 `data/academy.db`를 지운 뒤 실행하세요. 그때만 `luna`/`hoot`/`mintie`/`peach`/`cocoa`/`sunny` (비밀번호 `magic1234`)가 생겨요.
> 새 회원 가입: admin으로 로그인 → 👥/🔑 메뉴의 **추천 코드** → 코드 만들기 → 그 코드로 입학 신청.

> 같이 있는 느낌을 보여 주려면 **크롬 일반 창 + 시크릿 창**에 서로 다른 계정으로 로그인해서 같은 방에 들어가 보세요. 3D 방에 두 마법사가 나타나고, 한쪽에서 응원하면 다른 쪽에 반짝이가 터져요.

### 자주 막히는 곳
| 증상 | 해결 |
|---|---|
| `Port 8080 was already in use` | 이미 실행 중인 서버가 있어요. Console의 빨간 네모(Terminate)로 끄고 다시 실행 |
| 프로젝트에 빨간 X | 프로젝트 우클릭 → Maven → Update Project (Force Update 체크) |
| `release version 17 not supported` | Window → Preferences → Java → Installed JREs에 JDK 17 이상 추가하고 체크 |
| 한글이 깨져 보임 | Window → Preferences → General → Workspace → Text file encoding을 **UTF-8**로 |
| 랭킹/그래프가 비어 있음 | 시연 기록은 DB를 만든 날 기준 14일치예요. 서버를 끄고 `data/academy.db`를 지운 뒤 다시 실행하면 오늘 기준으로 새로 만들어져요 |

---

## 2. 폴더 구조: 어떤 파일을 어디에 만드나

```
magic-academy/
├─ pom.xml                         ← 사용할 라이브러리 목록 (Maven)
├─ data/academy.db                 ← ★ 제출용 DB 파일 (SQLite, 자동 생성)
├─ uploads/                        ← 업로드된 파일이 실제로 저장되는 곳
├─ logs/academy.log                ← 실행 로그 (자동 생성)
└─ src/
   ├─ main/java/com/academy/       ← 자바 코드 (패키지 = 역할별 폴더)
   │  ├─ AcademyApplication.java   ← 웹 서버 시작점 (main)
   │  ├─ domain/                   ← ① 도메인: DB 테이블과 1:1인 엔티티
   │  ├─ repository/               ← ② 퍼시스턴스 계층: DB 읽기/쓰기
   │  ├─ service/                  ← ③ 비즈니스 계층: 규칙과 로직
   │  ├─ web/                      ← ④ MVC 컨트롤러: HTML 화면
   │  ├─ api/                      ← ④ REST 컨트롤러: JSON API
   │  ├─ dto/                      ← 폼/요청/응답 전용 객체 (+ 검증 규칙)
   │  ├─ exception/                ← 예외 클래스 + 전역 예외 처리
   │  ├─ security/                 ← 로그인 사용자 정보
   │  ├─ config/                   ← 보안, 다국어, 스케줄, 시연 데이터 설정
   │  └─ stats/                    ← ★ 데이터 구성 프로그램 (통계 가공)
   ├─ main/resources/
   │  ├─ application.yml           ← 설정 (DB 경로, 사이트 이름, 업로드 제한…)
   │  ├─ messages*.properties      ← 다국어 문구 (한국어/영어)
   │  ├─ templates/                ← HTML 화면 (Thymeleaf)
   │  └─ static/                   ← CSS, JS, 이미지, 폰트 (그대로 전달)
   └─ test/java/com/academy/       ← 단위 테스트
```

### Spring Boot가 파일을 찾는 규칙 (발표 때 자주 묻는 부분)
- **자바 클래스는 반드시 `com.academy` 패키지 아래**에 있어야 해요. `@SpringBootApplication`이 붙은 `AcademyApplication`의 패키지와 그 하위 패키지만 자동으로 스캔해서 `@Controller`, `@Service`, `@Repository`를 찾아 객체(빈)로 만들어 줘요.
- **HTML은 `src/main/resources/templates/`**. 컨트롤러가 `return "rooms/list";`라고 하면 `templates/rooms/list.html`을 찾아요.
- **CSS/JS/이미지는 `src/main/resources/static/`**. `static/css/style.css`는 브라우저에서 `/css/style.css` 주소로 열려요.
- **에러 화면은 `templates/error/404.html`처럼 상태코드 이름**으로 두면 Spring Boot가 자동으로 써요.
- **설정은 `application.yml`**. 사이트 이름은 `academy.name` 한 곳만 바꾸면 모든 화면에 반영돼요.

### Eclipse에서 새 파일 만들 때
- 새 클래스: 원하는 패키지(예: `com.academy.service`) 우클릭 → **New → Class**
- 새 HTML: `templates/rooms` 폴더 우클릭 → **New → File** → `이름.html`
- 새 패키지: `src/main/java` 우클릭 → **New → Package** → `com.academy.xxx`

---

## 3. 3계층 구조 + 도메인 + DB

```
브라우저 ──HTTP──▶ [컨트롤러]  web/ · api/        요청 받기, 검증, 화면/JSON 결정
                       │
                       ▼
                  [서비스]     service/            규칙: 정원 초과? 내 글인가? 로그 남기기
                       │
                       ▼
                  [리포지토리] repository/         JPA로 SQL 없이 DB 접근
                       │
                       ▼
                  [도메인]     domain/   ◀──▶   data/academy.db (SQLite)
```

### 도메인 (`domain/`, 테이블 = 클래스)
| 엔티티 | 테이블 | 뜻 |
|---|---|---|
| `Member` | member | 회원 (비밀번호는 BCrypt 암호화) |
| `StudyRoom` | study_room | 자습실 |
| `RoomVisit` | room_visit | 입장~퇴장 한 번 (`leftAt`이 null이면 지금 방에 있음) |
| `FocusSession` | focus_session | 집중 타이머 한 번 |
| `EventLog` | event_log | 원본 로그: ENTER/LEAVE/FOCUS_START/FOCUS_END/CHEER |
| `TaskPost` | task_post | "지금 하는 일" 카드 |
| `Cheer` | cheer | 응원 |
| `RoomFile` | room_file | 업로드 파일 정보 (실제 파일은 uploads/) |
| `DailyStat` | daily_stat | ★ 통계 프로그램 결과: 회원별 하루 요약 |
| `RoomHourlyStat` | room_hourly_stat | ★ 통계 프로그램 결과: 방별 시간대 혼잡도 |
| `MemberBadge` | member_badge | ★ 통계 프로그램 결과: 규칙으로 얻은 칭호 |
| `DailyTimetable` | daily_timetable | ★ 통계 프로그램 결과: 하루 10분 단위 144칸 표 |
| `AwayPeriod` | away_period | 자리비움 구간 |
| `SharedTimetable` | shared_timetable | 친구에게 공유한 하루 표 스냅샷 |
| `RoomInvite`, `RoomMember` | room_invite, room_member | 초대장, 초대로 얻은 방 출입 권한 |
| `AvatarLook` | (member 테이블 안의 칸) | 캐릭터 꾸미기 값 (@Embeddable) |

테이블은 직접 만들지 않아요. `application.yml`의 `ddl-auto: update` 덕분에 엔티티를 보고 Hibernate가 자동으로 만들어요.

### 리포지토리 (`repository/`)
`JpaRepository<엔티티, Long>`을 상속한 인터페이스만 만들면 `save`, `findById`, `delete`가 생겨요. `findByUsername`처럼 **메서드 이름만으로 쿼리가 만들어지고**, 복잡한 것은 `@Query`로 JPQL을 썼어요.

### 서비스 (`service/`)
| 클래스 | 하는 일 |
|---|---|
| `MemberService` | 가입(중복 검사 + 암호화), 프로필 수정, 프로필 사진 |
| `RoomService` | 방 CRUD, 방장만 수정/삭제, 정원 검사 |
| `PresenceService` | 입장/퇴장/heartbeat, 1분마다 응답 없는 사람 자동 퇴장 |
| `FocusService` | 타이머 시작/종료 (시각은 서버 시계로 기록) |
| `TaskService` | 하는 일 카드 + 응원 |
| `RoomFileService`, `FileStorageService` | 파일 업로드/다운로드 (UUID 이름으로 저장, 위험 확장자 차단) |
| `EventLogger` | 모든 행동을 event_log에 한 줄씩 기록 |
| `StatsQueryService` | 통계 테이블을 읽어 화면용으로 정리 |

`@Transactional`: 서비스 메서드 하나가 하나의 트랜잭션이라 중간에 실패하면 전부 되돌려요.

---

## 4. 요청이 흐르는 순서 (예시 3개)

### 예시 ① 회원가입 (폼 + 검증)
1. `GET /signup` → `AuthController.signupForm()` → 빈 `SignupForm`을 모델에 담아 `auth/signup.html`
2. 사용자가 제출 → `POST /signup` → `AuthController.signup(@Valid SignupForm, BindingResult)`
3. `@Valid`가 `SignupForm`의 `@NotBlank`, `@Pattern`, `@Size`, `@AssertTrue` 규칙을 검사 → 틀리면 `BindingResult`에 에러
4. 컨트롤러가 직접 검사: 비밀번호 확인 일치, 아이디 중복 → `rejectValue`
5. 에러가 있으면 같은 화면을 다시 보여 줌 (`th:errors`로 칸마다 빨간 메시지, 입력값 유지)
6. 통과하면 `MemberService.signup()` → BCrypt 암호화 → `MemberRepository.save()`
7. `redirect:/login` (PRG 패턴: 새로고침해도 두 번 가입되지 않음)

검증 메시지는 `messages.properties`의 `valid.*` 키에서 읽어서 영어 화면(`?lang=en`)에서는 영어로 나와요.

### 예시 ② 로그인 / 회원·비회원 구분
- `config/SecurityConfig.java`에서 주소별 권한을 정해요.
  - 누구나: `/`, `/rooms`(목록 구경), `/stats`, `/login`, `/signup`, 정적 파일
  - 회원만: 자습실 입장 `/rooms/{id}`, 방 만들기, 마이페이지, 모든 쓰기 API
  - 관리자만: `POST /api/stats/aggregations`
- 로그인 폼은 `POST /login`으로 가고, **Spring Security가 처리**해요. `LoginMemberService.loadUserByUsername()`이 DB에서 회원을 찾고, 비밀번호는 BCrypt로 비교해요.
- 로그인 안 한 사람이 회원 페이지에 가면 `/login`으로, API를 부르면 `401`을 받아요.
- 화면에서는 `sec:authorize="isAuthenticated()"`로 메뉴를 다르게 보여 줘요.
- 컨트롤러에서는 `@AuthenticationPrincipal LoginMember me`로 로그인한 사람을 꺼내요.

### 예시 ③ 자습실 입장 → 집중 → 응원 (REST + JS)
1. `GET /rooms/2` → `RoomPageController.detail()` → `rooms/detail.html` (3D 방 + 오른쪽 패널)
2. 페이지가 열리면 `static/js/room.js`가 `POST /api/rooms/2/presence` (입장) → `PresenceService.enter()` → room_visit, event_log(ENTER) 저장 → `201 Created`
3. 30초마다 `PUT /api/rooms/2/presence` (heartbeat), 5초마다 `GET .../presence`와 `GET .../tasks`로 화면 갱신
4. "시작" 버튼 → `POST /api/rooms/2/focus-sessions` → focus_session 생성 + event_log(FOCUS_START)
5. "멈춤" → `PUT /api/focus-sessions/{id}` `{"status":"DONE"}` → 집중 시간 계산(최대 4시간) + event_log(FOCUS_END)
6. 친구 카드의 ✨ 버튼 또는 3D 아바타 클릭 → `POST /api/tasks/{id}/cheers` → cheer + event_log(CHEER)
7. "나가기"나 창 닫기 → `DELETE /api/rooms/2/presence` → 퇴장 기록, 켜져 있던 타이머도 종료

---

## 5. REST API 정리

자원(명사)을 주소로, 동작은 HTTP 메서드로 나눴어요. 성공/실패는 상태 코드로 알려 줘요.

| 메서드 | 주소 | 동작 | 성공 코드 |
|---|---|---|---|
| GET | `/api/rooms` | 방 목록 (`?q=` 검색) | 200 |
| POST | `/api/rooms` | 방 만들기 | 201 + Location |
| GET / PUT / DELETE | `/api/rooms/{id}` | 조회 / 수정 / 삭제 | 200 / 200 / 204 |
| GET / POST / PUT / DELETE | `/api/rooms/{id}/presence` | 있는 사람 / 입장 / heartbeat / 퇴장 | 200 / 201 / 204 / 204 |
| GET / POST | `/api/rooms/{id}/tasks` | 하는 일 목록 / 공유 | 200 / 201 |
| PUT / DELETE | `/api/tasks/{id}` | 수정(완료 표시) / 삭제 | 200 / 204 |
| GET / POST | `/api/tasks/{id}/cheers` | 응원 목록 / 보내기 | 200 / 201 |
| POST | `/api/rooms/{id}/focus-sessions` | 타이머 시작 | 201 |
| PUT | `/api/focus-sessions/{id}` | 타이머 종료 | 200 |
| GET / POST | `/api/rooms/{id}/files` | 자료 목록 / **업로드** (multipart) | 200 / 201 |
| GET / DELETE | `/api/files/{id}` | **다운로드** / 삭제 | 200 / 204 |
| GET | `/api/members/me/stats?days=14` | 내 하루 통계 | 200 |
| GET | `/api/members/{id}/avatar` | 프로필 사진 | 200 / 404 |
| GET | `/api/stats/rankings` | 주간 랭킹 | 200 |
| POST | `/api/stats/aggregations` | (관리자) 통계 재가공 (결과에 `alchemyStats` 행 수 포함) | 201 |
| GET | `/api/castle` · `/api/castle/secrets` | 성의 문 목록 / 내가 찾은 비밀 | 200 |
| POST | `/api/castle/secrets/{key}` | 비밀 발견 | 201(처음) / 200(이미) / 404 |
| GET | `/api/alchemy/me` · `/api/alchemy/shop` | 내 골드·가방·조합법 / 상점 | 200 |
| POST | `/api/alchemy/gather` · `/brew` · `/sell` · `/buy` | 채집 / 조합 / 판매 / 구매 | 200 (실패 400, 쿨타임 429) |
| GET / POST | `/api/rooms/{roomId}/chat` | 채팅 목록 / 보내기 | 200 / 201 (도배 429) |
| GET / PUT | `/api/rooms/{roomId}/positions` · `/positions/me` | 캐릭터 위치 | 200 / 204 |

실패 응답은 항상 같은 JSON 모양이에요 (`exception/ApiExceptionHandler.java`):
```json
{ "status": 409, "error": "Conflict", "message": "자리가 꽉 찼어요.", "fieldErrors": {}, "timestamp": "..." }
```
400(검증 실패·깨진 JSON), 401(로그인 필요), 403(권한 없음·CSRF 없음), 404(없음), 405(잘못된 메서드), 409(규칙 충돌), 413(파일 너무 큼), 429(채집 쿨타임·채팅 도배, `Retry-After` 헤더)를 구분해서 써요.

화면 폼도 REST 규칙을 따라요. HTML 폼은 GET/POST만 되지만 `th:method="put"`이 숨은 `_method` 칸을 만들어 주고, `application.yml`의 `hiddenmethod` 설정으로 `PUT /rooms/{id}`, `DELETE /rooms/{id}`로 처리돼요.

---

## 6. 필수 기능이 어디에 있나 (채점표 대응)

| 채점 항목 | 구현 위치 |
|---|---|
| 3계층 + 도메인 + DB | `web`·`api`(컨트롤러) → `service` → `repository` → `domain`(엔티티) → SQLite. 컨트롤러는 저장소를 직접 부르지 않고, API는 엔티티 대신 `dto/ApiResponses` 레코드를 내보내요 |
| 컨트롤러에 의한 제어 | `web/*Controller`(화면), `api/*ApiController`(REST). 성 화면 `CastlePageController`, 물약 `AlchemyApiController` |
| 폼 입출력 + 검증 | `dto/SignupForm`, `RoomForm`, `ProfileForm` + `templates/auth/signup.html`, `rooms/form.html`. API 요청도 `dto/ApiRequests`(`GatherRequest`, `BrewRequest`, `TradeRequest`, `ChatSend`, `PositionUpdate` …) + `@Valid` |
| 보안 | `config/SecurityConfig`, BCrypt(`PasswordConfig`), CSRF 토큰(`layout.html` meta + `common.js`의 `api()`), 업로드 확장자 차단·경로 검사(`FileStorageService`), 휴게실·숨은 방 접근 검사(`RoomService.canAccess`), XSS 방지(`esc()`, Thymeleaf 이스케이프), 하교 확인 창 |
| 예외 처리 | `exception/ApiExceptionHandler`(JSON: 400/401/403/404/405/409/413/429), `PageExceptionHandler`(화면), `templates/error/400·403·404·500.html`. 테스트 `ApiErrorPathTest` |
| 로그 | 각 서비스의 `log.info(...)`(입장·집중·채집·조합·판매·구매·비밀 발견·방 생성), `logs/academy.log` 파일 |
| 다국어 (옵션) | `messages.properties` / `messages_ko` / `messages_en`, `WebConfig`(`?lang=en`), 사이드바 English 버튼. JS 문구는 `window.I18N` |
| DB 구성/처리 | `domain/` 엔티티 20여 개(원본 로그 + 가공 결과 테이블), `repository/`, SQLite `data/academy.db` |
| 회원/비회원 구분 로그인 | `SecurityConfig`의 `authorizeHttpRequests`: 비회원은 안내·목록·통계만, 성(`/castle`)·방 입장은 로그인 필요 |
| 회원가입 | `AuthController`, `MemberService.signup` (기숙사 선택, 아이디 실시간 중복 확인) |
| 파일 업로드/다운로드 | 자습실 자료실(`FileApiController`, `RoomFileService`), 프로필 사진(`MyPageController.uploadAvatar`) |
| RESTful | `api/` 패키지 전체 (5장 표, 0-000장 추가분) |
| **추가 ① 데이터 구성 프로그램** | `stats/StatsAggregator`, `stats/StatsBatchApplication` (7장): 집중·방문 로그 → `daily_stat`·`room_hourly_stat`·`daily_timetable`·칭호, **물약 공방 로그·비밀 발견 → `daily_alchemy_stat`(물약 경제)** |
| **추가 ② DB와 무관한 추가 프로그램** | `static/js/castle.js`(3D 성 탐험·대계단·채집·가마솥), `static/js/room3d.js`(픽셀 3D 자습실) — Three.js, 서버 DB 없이 브라우저에서 동작 (8장) |

---

## 7. ★ 데이터 구성(생성) 프로그램: 통계 가공기

**AI 없이, 사용자 행동에서 나온 원본 로그를 의미 있는 통계로 바꾸는 프로그램**이에요.

```
[수집]  사용자가 입장/퇴장/타이머/응원  →  event_log, room_visit, focus_session
           (PresenceService, FocusService, TaskService 가 EventLogger 로 기록)
        채집/조합/판매/구매, 비밀 발견   →  alchemy_log, secret_discovery
           (AlchemyService, CastleService 가 기록)
              │
[가공]  StatsAggregator
           ① 구간 자르기: 23:40~00:20 집중이면 어제 20분 + 오늘 20분,
              9:40~10:20이면 9시 칸 20분 + 10시 칸 20분으로 나눠 담기
           ② 스윕 라인: 입장 +1 / 퇴장 -1 을 시간순으로 더해 "동시 접속 최대 인원"
           ③ 연속 집중 일수: 하루 1분 이상 집중하면 전날 streak + 1
           ④ 칭호 규칙: 새벽 4~7시 10분 이상 → 새벽 부엉이, 하루 3시간 → 모래시계 장인 …
           ⑤ 물약 경제: 공방 로그를 행동별로 더하고, 등급(완벽/실패)·번 골드·쓴 골드·
              가장 많이 캔 재료를 회원×날짜로 정리 (StatsAggregator.AlchemyDay)
              │
[저장]  daily_stat (회원×날짜), room_hourly_stat (방×날짜×시간), member_badge,
        daily_timetable (회원×날짜, 10분 단위 144칸),
        daily_alchemy_stat (회원×날짜: 채집·조합·완벽·실패·판매·구매·번/쓴 골드·비밀·최다 재료)
              │
[활용]  마이페이지 14일 그래프 · 칭호, 통계 화면 랭킹 · 기숙사 컵 · 물약 경제 · 히트맵,
        자습실 화면 "이 방이 붐비는 시간"
```

- 같은 날짜를 다시 계산하면 그 날 결과를 지우고 새로 만들어요(몇 번 돌려도 결과가 같음 = 멱등).
- **실행 방법 3가지**
  1. 웹 서버가 켜져 있으면 10분마다 자동 (`stats/StatsScheduler`)
  2. **단독 실행**: `stats/StatsBatchApplication.java` 우클릭 → Run As → Java Application. 웹 서버 없이 DB만 열어서 가공하고, 결과 행 수를 Console에 출력해요. 최근 N일만 하려면 Run Configurations → Arguments에 `7`
  3. 관리자로 로그인 → 통계 화면 → "지금 다시 가공하기" (`POST /api/stats/aggregations`)
- 검증: `src/test/java/.../StatsAggregatorTest.java` (구간 자르기, 스윕 라인, 물약 경제 합산 단위 테스트). 우클릭 → Run As → JUnit Test

> **시연용 과거 기록에 대해**: DB가 비어 있으면 `config/DemoDataInitializer`가 시연 계정 6명의 생활 패턴(밤형/새벽형, 25분/50분 뽀모도로)에 따라 14일치 기록(집중·방문 + 물약 공방 + 성의 비밀)을 실제 로그와 같은 형식으로 만들어요. 발표 화면의 그래프가 비지 않게 하려는 용도이고, 평가 대상은 이 기록을 가공하는 **StatsAggregator**예요. 필요 없으면 `application.yml`에서 `history-days: 0`.

---


### 통계는 이렇게 만들어져요 (예전 통계 화면 위쪽 그림을 여기로 옮김)

```
① 수집                         ② 가공                          ③ 저장                                 ④ 보여주기
입장·퇴장·타이머·응원·      ▶  구간 자르기 · 스윕 라인     ▶  하루 요약 · 시간대 혼잡도 ·        ▶  랭킹 · 기숙사 컵 ·
물약 공방·비밀                  StatsAggregator                 칭호 · 물약 경제                         물약 경제 · 히트맵
event_log · room_visit ·        (10분마다 / 단독 실행)          daily_stat · room_hourly_stat ·          통계 화면 · 마이페이지
focus_session · alchemy_log ·                                   member_badge · daily_alchemy_stat
secret_discovery
```

## 8. ★ 추가 프로그램: 픽셀 3D 자습실 (Three.js)

`static/js/room3d.js` (라이브러리는 `static/js/lib/three.module.js`에 포함해서 인터넷 없이도 동작)

- **도트 느낌**: 화면 크기의 1/3 해상도로 그린 뒤 CSS `image-rendering: pixelated`로 키워요.
- **고딕 방**: 뾰족 아치 스테인드글라스 창, 장미창, 기둥, 떠다니는 촛불, 반짝이는 먼지. 테마(도서관/온실/관측탑/물약실)마다 소품과 색이 달라요.
- **같이 있는 느낌**: `room.js`가 5초마다 받아 온 입장자 목록으로 마법사 아바타를 책상에 앉히고, 나가면 사라져요. 모자 띠 색 = 기숙사 색.
- **집중 표시**: 타이머를 켠 사람은 머리 위 빛 구슬, 책상 촛불, 펼친 책, 고개 숙인 자세.
- **상호작용**: 드래그로 둘러보기, 휠로 확대, **아바타 클릭 시 그 친구에게 응원**(레이캐스팅) → 반짝이 파티클 + 점프.
- **v3**: 카메라가 내 캐릭터를 가운데에 두고 따라가요. 의자를 누르면 앉고, 채팅은 머리 위 말풍선으로도 보여요.
- `room.js`와 `room3d.js`는 브라우저 이벤트(`presence`, `cheer-fx`, `avatar-click`, `chat-bubble`, `camera-zoom`, `my-move`)로만 대화해서 서로 독립적이에요.

---

## 9. 발표 순서 추천 (10분)

1. **개발 이유 (40초)**: 혼자 공부하면 집중이 안 되는데, 스터디카페·캠스터디는 부담스럽다 → 얼굴 없이 "같이 있는 느낌"만 주는 밤의 마법 학교
2. **회원/비회원 + 가입 (1분)**: 비회원으로 학교 안내 → "등교하기" 누르면 로그인 화면으로 → 입학 신청 폼에서 일부러 틀려 검증 메시지 → 기숙사 골라 가입 → 로그인하면 성 현관 홀에서 시작
3. **성 탐험 (2분)**: WASD로 복도 걷기 → 문 앞에서 인원 확인 → `M` 지도 → 대계단 탑의 움직이는 계단 올라타기 → 화장실 세면대로 비밀의 방 찾기(🗝️ 카운트 올라가는 것 보여 주기) → 내 기숙사 휴게실 / 다른 기숙사 휴게실은 잠김(403)
4. **대도서관 (1분)**: 대도서관 문 클릭 → 열람석 의자를 눌러 앉기 → 타이머 시작(머리 위 촛불) → 시크릿 창의 다른 계정과 채팅·응원 → 철문 너머 열람 제한 구역(7번째 비밀)
5. **물약 만들기 (2분)**: 안뜰·금지된 숲에서 채집(`E`) → 같은 곳 다시 캐면 "아직 자라는 중"(서버 429) → `B` 가방 → 물약 교실 가마솥에서 조합서 고르고 재료 넣고 젓기 → 등급 → 부엉이 상점에서 팔아 골드 올라가는 것
6. **데이터 구성 프로그램 + 물약 경제 (2분)**: GUIDE §7의 파이프라인 그림(또는 FLOW.md (f)) → `StatsBatchApplication` 단독 실행 Console 결과(`daily_alchemy_stat` 행 수) → 통계 화면 "⚗️ 물약 경제"(조합왕·가장 많이 캔 재료) → `StatsAggregator`의 구간 자르기·스윕 라인·`AlchemyDay` 코드
7. **구조 (1분 20초)**: Eclipse 패키지 트리로 3계층 → REST 표 → 오류 JSON 한 번(예: 쿨타임 429, 남의 방 수정 403) → English 버튼으로 다국어 → 테스트 28개 JUnit 초록불

> 시간이 모자라면 4번(대도서관)을 30초로 줄이고, 6번은 꼭 남겨 두세요(가산점 항목).

### 구두 질문 대비
- **"왜 SQLite?"** 파일 하나(.db)로 제출할 수 있고 설치가 필요 없어서. 동시 쓰기가 약해서 커넥션을 1개로 제한했어요.
- **"창을 그냥 닫으면?"** 30초마다 heartbeat를 보내고, 2분 넘게 안 오면 스케줄러가 마지막 신호 시각으로 퇴장 처리해요.
- **"타이머 시간을 조작하면?"** 시작/종료 시각을 브라우저가 아니라 서버 시계로 기록하고, 한 번에 최대 4시간으로 제한해요.
- **"비밀번호는?"** BCrypt 해시만 저장해요. 같은 비밀번호도 매번 다른 값이 돼요.
- **"파일 이름이 겹치면?"** 서버에는 UUID 이름으로 저장하고 원래 이름은 DB에 따로 둬요. 다운로드할 때 원래 이름(한글도)으로 돌려줘요.
- **"물약 통계는 실시간인가요?"** 아니요. 원본(`alchemy_log`)은 바로 쌓이고, 통계 프로그램이 10분마다(또는 단독 실행·관리자 버튼) 가공해서 `daily_alchemy_stat`에 저장해요. 화면은 가공된 테이블만 읽어서 빨라요.
- **"영어로 바꾸면?"** 사이드바 English → `?lang=en` → `SessionLocaleResolver`가 세션에 언어를 기억, `messages_en.properties` 문구로 그려요.
- **"엔티티를 그대로 JSON으로 안 보내는 이유?"** 비밀번호 같은 필드가 새거나 지연 로딩 오류가 나지 않게 `dto/ApiResponses`로 필요한 것만 내보내요.

---

## 10. 제출 준비

1. 서버를 끄고(Terminate) Eclipse에서 프로젝트 우클릭 → **Export → General → Archive File** → zip으로 저장 (또는 폴더째 압축)
2. `data/academy.db`가 들어 있는지 확인 (제출용 DB 파일)
3. 발표 PPT와 함께 하나의 압축 파일로 묶어서 제출

| 사용 기술 | 버전 |
|---|---|
| Java | 17 |
| Spring Boot | 3.5.16 (Web, Thymeleaf, Data JPA, Security, Validation) |
| DB | SQLite 3 (sqlite-jdbc 3.54) + Hibernate SQLite Dialect |
| 3D | Three.js r187 |
| 폰트 | 갈무리11 (픽셀 한글, OFL), UnifrakturMaguntia (고딕 영문, OFL) |
