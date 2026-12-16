# 🗺️ CODE-MAP — 파일별 한눈에 보기

> 노크턴(Nocturne) 프로젝트의 **모든 Java 파일 + 주요 템플릿·JS 파일**을 한 줄씩 정리한 지도예요.
> "이 파일 뭐 하는 거예요?", "이건 누가 불러요?" 같은 발표 질문에 바로 답할 수 있게 만들었어요.
>
> - 요청이 실제로 **어떤 순서로 흘러가는지**는 👉 [FLOW.md](FLOW.md) 를 보세요.
> - 자세한 설명서는 👉 [GUIDE.md](GUIDE.md)
> - 각 Java 파일 맨 위 주석(Javadoc)에도 **역할 / 누가 부르나 / 누구를 부르나** 가 똑같이 적혀 있어요. Eclipse 에서 클래스 이름에 마우스를 올리면 바로 보여요.

---

## 0. 먼저 큰 그림 (계층 = 층)

```
 브라우저(HTML + JS)
      │  ① 화면 주소(/castle, /rooms/3)        ② REST 주소(/api/...)  ← JS 가 fetch 로 부름
      ▼                                         ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │ config/SecurityConfig  : 로그인 했나? 관리자인가? (모든 요청의 문지기) │
 └──────────────────────────────────────────────────────────────────┘
      ▼                                         ▼
 web/  (화면 컨트롤러)                       api/  (REST 컨트롤러)
  → Model 에 값 담고 템플릿 이름 반환            → JSON(dto/ApiResponses) 반환
      └───────────────┬─────────────────────────┘
                      ▼
                service/   (규칙·검사·기록 = 진짜 일하는 곳)
                      ▼
                repository/ (DB 창구, Spring Data JPA)
                      ▼
                domain/    (엔티티 = 테이블 한 줄)  ──▶  SQLite: data/academy.db

 따로 도는 것: stats/ (원본 로그 → 통계 테이블 가공, 10분마다 or 단독 실행)
 예외가 나면: exception/ (ApiExceptionHandler → JSON, PageExceptionHandler → 에러 화면)
```

| 폴더 | 한 줄 요약 | 비유 |
|---|---|---|
| `config` | 서버 설정·보안·시작할 때 할 일 | 학교 규칙집 + 개교 준비 |
| `security` | 로그인한 사람 정보 | 학생증 |
| `web` | HTML 화면 컨트롤러 (`@Controller`) | 안내 데스크 |
| `api` | JSON REST 컨트롤러 (`@RestController`) | 창구 (JS 전용) |
| `dto` | 폼/요청/응답 모양 | 신청서 양식 |
| `service` | 비즈니스 로직 (`@Service`) | 실제 일하는 선생님 |
| `repository` | DB 접근 (`JpaRepository`) | 서류 보관실 직원 |
| `domain` | 엔티티·enum (테이블 모양) | 서류 그 자체 |
| `exception` | 예외 종류와 처리기 | 민원 처리반 |
| `stats` | 통계 가공 프로그램 | 밤마다 장부 정리하는 회계 |

> **공통 포인트 (발표 단골 질문)**
> - **컨트롤러는 얇게, 서비스는 두껍게**: 컨트롤러는 "받고 → 서비스 부르고 → 돌려주기" 만 해요. 검사/규칙은 전부 service 에 있어요.
> - **생성자 주입**: 모든 클래스가 `private final` 필드 + 생성자로 의존성을 받아요 (`@Autowired` 필드 주입 X).
> - **`@Transactional(readOnly = true)`** 를 서비스 클래스에 걸고, 쓰기 메서드에만 `@Transactional` 을 다시 붙였어요.
> - **엔티티를 JSON 으로 그대로 내보내지 않음** → `dto/ApiResponses` 의 record 로 바꿔서 응답.

---

## 1. 루트

| 파일 | 역할 | 누가 부르나 | 누구를 부르나 / 쓰는 것 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `AcademyApplication.java` | 웹 서버 시작점 (`main`) | Eclipse **Run As → Spring Boot App** | `SpringApplication.run` → 모든 `@Component` 조립, 톰캣 8080 | `@SpringBootApplication` = 설정 + 컴포넌트 스캔 + 자동 설정. 이 패키지(`com.academy`) 아래만 스캔해요. |

---

## 2. `config/` — 설정 · 시작할 때 할 일

서버가 켜질 때 스프링이 읽는 설정들이에요. 보안 규칙, 비밀번호 암호화, 다국어, 그리고 "처음 켰을 때 방 만들기" 같은 준비 작업이 여기 있어요.

| 파일 | 역할 | 누가 부르나 | 누구를 부르나 / 쓰는 것 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `SecurityConfig` | 주소별 권한, 로그인/로그아웃, `/api/**` 는 401 | 모든 HTTP 요청이 먼저 통과 | `LoginMemberService`, BCrypt | 비회원 허용: `/`, `/login`, `/signup`, `/stats`, GET `/rooms`, 🆕 `/password/forgot`·`/password/reset` 등. `/admin/**`·POST `/api/stats/aggregations` 는 **ADMIN** 만. 로그인 성공 → `/castle`. API 는 로그인 화면 대신 **401** (JS 가 받아서 `/login` 으로 이동). CSRF 는 켜져 있어 JS 가 `<meta name="_csrf">` 토큰을 헤더에 실어요. |
| `PasswordConfig` | `BCryptPasswordEncoder` 빈 등록 | `MemberService`, 초기화 클래스, Security | BCrypt | 같은 비밀번호도 **매번 다른 해시**(salt). DB 에 평문 비밀번호 없음. |
| `WebConfig` | 다국어: `?lang=en/ko`, 기본 한국어, 검증 메시지 다국어 | 모든 요청(인터셉터) | `messages*.properties` | `SessionLocaleResolver` → 한 번 바꾸면 세션 동안 유지. `@NotBlank(message="{valid.xxx}")` 도 같은 파일에서 읽음. |
| `AccountWebConfig` 🆕 | `PasswordChangeInterceptor` 를 모든 주소에 등록 | 스프링 MVC 시작 | `PasswordChangeInterceptor` | 정적 파일·`/me/password`·`/password/**`·`/error`·프로필 사진은 **제외**. WebConfig 를 안 건드리려고 따로 만든 설정. |
| `PasswordChangeInterceptor` 🆕 | 임시 비밀번호로 로그인한 사람은 비번을 바꿀 때까지 다른 화면 금지 | 모든 화면/API 요청 직전 | `SecurityContextHolder` → `LoginMember.isMustChangePassword()` | 화면 → `redirect:/me/password`, `/api/**` → **403 JSON** (`error: PASSWORD_CHANGE_REQUIRED`). 플래그는 세션의 LoginMember 에 있어서 **요청마다 DB 조회 없음**. |
| `SchedulingConfig` | `@Scheduled` 켜는 스위치 | 스프링 시작 | `StatsScheduler`, `PresenceService.sweepStaleVisits` | `academy.scheduling.enabled=false` 면 꺼짐 → 통계 배치 단독 실행 때 사용. |
| `SiteInfo` | 사이트 이름/소개를 yml 에서 읽기 | 템플릿 `${@siteInfo.name}` | `application.yml` 의 `academy.*` | 이름을 바꾸려면 yml 한 줄만 고치면 모든 화면에 반영. |
| `CommonRoomInitializer` | 관리자 계정·공용 방(대연회장, 대도서관, 휴게실 4, 숨겨진 방 2)을 **없을 때만** 생성 | 스프링 시작 직후 (`ApplicationRunner`, `@Order(2)`) | `MemberRepository`, `StudyRoomRepository`, `ChatMessageRepository` | 관리자 기본 계정 **admin / admin1234**. 매번 켜도 중복으로 안 만듦(있는지 먼저 확인). |
| `DemoDataInitializer` | 빈 DB 에 시연용 회원 6명·방 4개·14일치 로그 생성 후 통계 가공 | 스프링 시작 직후 (`@Order(1)`) — `academy.demo.enabled=true` 일 때만 | 각종 Repository + `StatsAggregator.aggregate` | 실제 서비스와 **똑같은 형식**(room_visit, focus_session, event_log, alchemy_log)으로 만들고 고정 시드 `Random(2026)` → 매번 같은 결과. 시연 계정 비번 `magic1234`. 기본값은 꺼짐(`DEMO_ENABLED`). |
| `OnboardingInterceptor` 🆕 | 입학 문지기: 입학 준비(캐릭터→배정→지팡이)가 안 끝난 회원을 지금 단계 화면으로 돌려보냄 | 모든 요청 (`WebConfig` 가 등록) | `MemberService.find`, `OnboardingStep.getPath` | API 는 화면 이동 대신 **403 JSON**. 정적 파일·`/logout`·`/error`·`/welcome/**`·`/api/onboarding/**`·`/password/**` 는 제외(`EXCLUDED`). 다 끝난 회원은 세션에 표시 → 다음부터 DB 안 봄. 예전 회원(기숙사 있음)은 통과. |
| `SchemaUpgrader` 🆕 | 옛 DB 의 `member.house NOT NULL` 풀기 | 스프링 시작 (`@Order(0)`) | JdbcTemplate (`PRAGMA table_info`) | `ddl-auto: update` 는 NOT NULL 을 안 바꿔서, SQLite 방식(새 테이블→복사→이름 바꾸기)으로 한 번만 고침. 데이터 그대로. |

---

## 3. `security/` — 로그인한 사람

| 파일 | 역할 | 누가 부르나 | 누구를 부르나 / 쓰는 것 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `LoginMember` | 세션에 저장되는 로그인 정보 (`UserDetails`) | 컨트롤러가 `@AuthenticationPrincipal LoginMember me` | `Member` 값 복사 | 권한은 `"ROLE_" + role` (ROLE_USER / ROLE_ADMIN). 닉네임을 고치면 `me.setNickname()` 으로 화면 머리줄도 바로 반영. `mustChangePassword` 🆕 = 로그인할 때 Member 에서 복사, 비번을 바꾸면 `false` 로. |
| `LoginMemberService` | 로그인 때 아이디로 회원 찾기 (`UserDetailsService`) | **Spring Security** (POST /login 처리 중) | `MemberRepository.findByUsername` | 우리가 직접 로그인 POST 컨트롤러를 만들지 않았어요. Security 가 이걸 불러 비밀번호를 BCrypt 로 비교해요. |

---

## 4. `web/` — 화면(HTML) 컨트롤러

`@Controller` 들이에요. **Model 에 값을 담고 템플릿 이름(String)을 돌려주면** Thymeleaf 가 `templates/xxx.html` 을 그려서 브라우저로 보내요. 폼 저장 후에는 `redirect:` (PRG 패턴).

| 파일 | 주소 | 누가 부르나 | 누구를 부르나 / 쓰는 것 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `HomeController` | `GET /` → `index.html` | 브라우저(누구나) | `RoomService.list/commonRoom`, `StatsQueryService.weeklyRanking(5)` | 메인은 **안내 페이지**. 실제 활동은 "등교하기" → `/castle`. |
| `AuthController` | `GET /login`, `GET·POST /signup` | 브라우저(비회원) | `SignupCodeService.isUsable`, `MemberService.signup` | `@Valid` + `BindingResult` 로 오류를 폼에 다시 표시. 추천 코드·비번 확인·아이디 중복은 **직접 검사**해서 `rejectValue`. 성공하면 `redirect:/login` (새로고침해도 중복 가입 X). |
| `AdminPageController` 🆕 | `GET·POST /admin/codes`, `POST /admin/codes/{id}/revoke` | 관리자 | `SignupCodeService.issue/list/revoke` → `admin/codes.html` | `/admin/**` 는 SecurityConfig 에서 ADMIN 만 통과. 서비스에서도 `isAdmin()` 한 번 더 확인(이중 방어). 새 코드는 flash 로 한 번만 보여 줌. |
| `AdminMemberController` 🆕 | `GET /admin/members(?q=)`, `POST /admin/members/{id}/temp-password` | 관리자 | `AccountService.members/issueTempPassword`, `MailService.isEnabled` → `admin/members.html` | 메일로 보냈으면 토스트만, **못 보냈으면 임시 비밀번호를 flash 로 화면에 딱 한 번** 보여 줌(새로고침하면 사라짐). 로그에는 비밀번호를 남기지 않음. |
| `AccountController` 🆕 | `GET /me/account`, `POST /me/email`, `GET·POST /me/password` | 회원 (임시 비번이면 인터셉터가 강제로 보냄) | `AccountService` → `me/account.html`, `me/password.html` | 내 정보(아이디·가입일·기숙사·추천 코드) 읽기 전용 + 이메일 + 비밀번호 변경. 바꾸면 `me.setMustChangePassword(false)` → 강제 변경이었으면 `/castle` 로. |
| `PasswordResetController` 🆕 | `GET·POST /password/forgot`, `GET·POST /password/reset?token=` | 비회원 (로그인 화면 링크, 메일 속 링크) | `PasswordResetService` → `auth/forgot.html`, `auth/reset.html` | 계정이 있든 없든 **항상 같은 안내 문구** (계정 존재 여부를 숨김). 재설정 성공 → `/login` (flash `resetDone`). |
| `CastlePageController` | `GET /castle(?from=방번호)` → `castle.html` | 로그인 직후 기본 이동, 방에서 나올 때 | `MemberService`, `CastleService.houseColors` | 화면 틀만 그려요. **문 목록은 castle.js 가 `/api/castle` 로 따로 받아요.** `from` 이 있으면 그 방 문 앞에서 시작. |
| `RoomPageController` | `/rooms`, `/rooms/new`, `/rooms/{id}`, `/rooms/{id}/edit`, PUT·DELETE `/rooms/{id}`, `/rooms/lounge` | 브라우저 | `RoomService`, `FocusService.running`, `StatsQueryService`(히트맵), `MemberService` | HTML 폼은 GET/POST 만 되므로 **숨은 `_method=put/delete`** 로 PUT/DELETE (yml 의 `hiddenmethod.filter`). 상세는 `getAccessible` 로 권한 검사 → 안 되면 403 화면. |
| `MyPageController` | `/me`, `/me/edit`, PUT `/me`, `/me/avatar`(GET·PUT·POST) | 회원 | `MemberService`, `StatsQueryService`, `FocusService`, `TimetableService`, `RoomService`, `AlchemyService` | 마이페이지 하나에 통계 요약·14일 막대·칭호·오늘 하루 표·물약 카드·내 방을 모아 보여 줌. 프로필 사진은 `multipart` 업로드. |
| `StatsPageController` | `GET /stats` → `stats/index.html` | 누구나 | `StatsQueryService`(랭킹, 기숙사 컵, 물약 경제, 히트맵), `RoomService` | **가공 테이블만 읽어요** (원본 로그를 매번 계산하지 않음 → 빠름). |
| `TimetablePageController` | `GET /timetables`, `GET /timetables/{code}` | 회원 / 링크 받은 누구나 | `TimetableService` | 공유 링크는 비회원도 볼 수 있게 SecurityConfig 에서 permitAll. |
| `InvitePageController` | `GET /invites/{code}`, `POST /invites/{code}/accept` | 초대 링크 받은 사람 | `InviteService`, `RoomService` | 수락하면 `room_member` 에 등록 → 비공개 방 입장 가능 → `redirect:/rooms/{id}`. |
| `NavModelAdvice` | 모든 화면 머리줄 값 자동 주입 | 스프링 MVC (`@ControllerAdvice`) | `MemberService.find` | `navHouse` 로 `<html data-house>` 를 정해 **기숙사 색 테마**. 사진 없는 사람은 이미지 요청 안 함(404 방지). |
| `ViewHelper` | 템플릿 형식 도우미 `@fmt` | 템플릿 `${@fmt.duration(초)}` | 없음 | 3725초 → "1시간 2분", 21 → "밤 9시", 바이트 → KB/MB. |

---

## 5. `api/` — REST 컨트롤러 (JSON)

`@RestController` 들이에요. **JS(fetch)가 부르고, JSON 을 돌려줘요.** 주소는 자원(명사) 중심, 동작은 HTTP 메서드로 구분해요 (`POST`=만들기 201, `PUT`=수정, `DELETE`=삭제 204). 오류는 전부 `ApiExceptionHandler` 가 같은 JSON 모양으로 바꿔요.

| 파일 | 주소 | 누가 부르나 (JS) | 누구를 부르나 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `CastleApiController` | `GET /api/castle`, `GET /api/castle/secrets`, `POST /api/castle/secrets/{key}` | `castle.js`(10초마다), `room3d.js` | `CastleService` | 비밀을 **처음** 찾으면 201, 이미 찾았으면 200. |
| `PresenceApiController` | `/api/rooms/{id}/presence` (GET·POST·PUT·DELETE), `/presence/status`, `/positions`, `/positions/me` | `room.js` | `PresenceService`, `RoomService` | 입장=POST(201/200), heartbeat=PUT(204, 30초마다), 퇴장=DELETE(204). "방에 있음"을 **자원**으로 본 설계. |
| `FocusApiController` | `POST /api/rooms/{id}/focus-sessions`, `PUT /api/focus-sessions/{id}`, `GET /api/members/me/focus-sessions(/running)` | `room.js` 모래시계 | `FocusService` | 종료는 `{"status":"DONE"}` 만 허용. 켜진 타이머 없으면 **204**. |
| `ChatApiController` | `GET /api/rooms/{id}/chat?after=`, `POST` | `room.js`(2초 폴링) | `ChatService` | 웹소켓 대신 **폴링**: 마지막으로 받은 id 이후만 요청 → 가볍게. |
| `TaskApiController` | `/api/rooms/{id}/tasks`, `/api/tasks/{id}`, `/api/tasks/{id}/cheers` | `room.js` | `TaskService` | 응원은 `event_log` 에도 CHEER 로 기록 → 통계 칭호 재료. |
| `FileApiController` | `GET·POST /api/rooms/{id}/files`, `GET·DELETE /api/files/{id}` | `room.js` 자료실 | `RoomFileService` | 업로드 `multipart/form-data`(필드 `file`), 다운로드 `Content-Disposition: attachment` + **UTF-8 파일명**. |
| `InviteApiController` | `POST·GET /api/rooms/{id}/invites`, `DELETE /api/invites/{code}` | `room.js` | `InviteService` | 생성 응답의 `Location` = `/invites/{code}`. |
| `RoomApiController` | `/api/rooms` CRUD | 외부/테스트, JS | `RoomService` | 화면 컨트롤러와 **같은 서비스**를 씀 → 규칙이 한 곳에. |
| `MemberApiController` | `/api/members/me`, `/me/stats`, `/{id}/avatar`, `/check-username` | `common.js`(가입 아이디 확인), `room.js` | `MemberService`, `StatsQueryService` | 아이디 중복 확인은 비회원도 가능(permitAll). |
| `TimetableApiController` | `/api/members/me/timetable`, `/api/timetables(/{code}(/cheers))` | `timetable.js` | `TimetableService` | 내 하루 표는 **원본에서 실시간 계산**, 공유는 그 순간의 **스냅샷** 저장. |
| `StatsApiController` | `GET /api/stats/rankings`, `POST /api/stats/aggregations` | 브라우저 / 관리자 | `StatsQueryService`, `StatsAggregator` | "재계산"을 **작업(aggregation) 자원을 새로 만든다**(POST → 201)고 표현. |
| `AlchemyApiController` | `/api/alchemy/me, gather, brew, sell, shop, buy` | `alchemy.js` | `AlchemyService` | 채집 쿨타임이면 **429 + `Retry-After` + `retryAfterSec`**. |

---

## 6. `service/` — 진짜 일하는 곳

규칙 검사, 권한 확인, DB 기록이 모두 여기서 일어나요. **[데이터 수집기]** 표시가 있는 서비스는 사용자의 행동을 원본 로그로 남겨요 → `stats/` 가 나중에 가공.

| 파일 | 역할 | 누가 부르나 | 누구를 부르나 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `MemberService` | 가입·조회·프로필·캐릭터·프로필 사진 | `AuthController`, `MyPageController`, `MemberApiController`, 다른 서비스들(`get`) | `MemberRepository`, `PasswordEncoder`, `SignupCodeService.consume`, `FileStorageService` | `signup()` 은 **한 트랜잭션**: 추천 코드 사용 처리 + 회원 저장. 코드가 틀리면 예외 → 둘 다 취소(롤백). 비밀번호는 `passwordEncoder.encode`. 🆕 가입 때 `email` 도 저장(소문자), `isEmailTaken()` 으로 중복 확인. |
| `SignupCodeService` 🆕 | 추천 코드 발급·확인·사용·중지 | `AdminPageController`, `AuthController`, `MemberService` | `SignupCodeRepository`, `MemberRepository`, `CodeGenerator` | 코드 모양 `NOC-XXXXXX`. 사용 횟수 1~100, 기한 0~365일(0=무기한). 입력은 `normalize`(공백 제거·대문자) → 대소문자 상관없음. |
| `AccountService` 🆕 | 이메일·비밀번호 변경, (관리자) 회원 목록·임시 비밀번호 발급 | `AccountController`, `AdminMemberController` | `MemberRepository`, `PasswordEncoder`, `PasswordPolicy`, `MailService` | 비번 변경은 **지금 비번 확인 → 규칙 검사 → BCrypt**. 임시 비번 = 10글자 → BCrypt 저장 + `mustChangePassword=true` → 메일. 실패 시 결과에 원문을 담아 관리자 화면에만. 관리자 확인 이중 방어. 테스트 있음. |
| `PasswordResetService` 🆕 | 스스로 비밀번호 재설정 (메일 링크) | `PasswordResetController` | `MemberRepository`, `PasswordResetTokenRepository`, `PasswordEncoder`, `MailService` | 32바이트 무작위 토큰 → **DB 에는 SHA-256 해시만**. 30분 만료, 1회용, 쓰면 같은 회원의 다른 링크도 무효, 회원당 1시간 3번까지. 메일이 꺼져 있으면 토큰을 만들지 않음. 테스트 있음. |
| `MailService` 🆕 | 메일 한 통 보내기 | `AccountService`, `PasswordResetService` | `ObjectProvider<JavaMailSender>` | `MAIL_HOST` 가 없으면 보내지 않고 `false` (서버는 정상 시작). 실패해도 예외 대신 `false`. 본문(비번·링크)은 로그에 절대 안 남김, 주소는 `ab***@gmail.com` 처럼 가림. |
| `PasswordPolicy` 🆕 | 비밀번호 규칙 검사 + 임시 비밀번호 생성 | `AccountService`, `PasswordResetService` | `SecureRandom` | 규칙은 가입과 같음(8~30자, 영문+숫자). 임시 비번은 헷갈리는 글자(0,O,1,l,I) 없이 10글자, 영문·숫자 반드시 포함. |
| `RoomService` | 방 CRUD + **출입 권한 판단(`canAccess`)** | 거의 모든 컨트롤러·서비스 | `StudyRoomRepository`, `RoomVisitRepository`, `RoomMemberRepository`, 삭제 시 딸린 Repository 11개, `FileStorageService` | 권한 규칙: 휴게실=그 기숙사+관리자, 숨겨진 방=찾은 사람+관리자, 비공개=방장+초대받은 사람, 나머지=누구나. 공용 방은 수정/삭제 불가, 사람이 있으면 삭제 불가(409). |
| `CastleService` | 성 문 목록 + 비밀 발견 | `CastleApiController`, `CastlePageController` | `RoomService`, 여러 Repository | 문 하나 = `Door`(인원, 집중 수, 잠김, 잠긴 이유). 숨겨진 방은 **찾은 사람에게만** 문이 생김. 방 비밀을 찾으면 칭호 SECRET_KEEPER. |
| `PresenceService` | **[데이터 수집기]** 입장/heartbeat/퇴장/자리비움/3D 위치 | `PresenceApiController`, 스케줄러 | `RoomVisitRepository`, `AwayPeriodRepository`, `FocusService`, `EventLogger`, `ChatService`, `PositionStore` | 정원 초과 409. 다른 방에 있으면 자동 퇴장 후 입장. **1분마다** heartbeat 가 120초 끊긴 방문을 마지막 신호 시각으로 퇴장 처리. |
| `FocusService` | **[데이터 수집기]** 집중 타이머 | `FocusApiController`, `PresenceService`, 화면 컨트롤러 | `FocusSessionRepository`, `RoomVisitRepository`, `AwayPeriodRepository`, `EventLogger`, `ChatService` | 시각은 **서버 시계** (브라우저 조작 방지). 방에 있어야 시작 가능, 동시에 하나만. 한 세션 최대 4시간(`MAX_SECONDS`). |
| `ChatService` | 방 채팅 | `ChatApiController`, `PresenceService`/`FocusService`(`system()`) | `ChatMessageRepository`, `RoomService`, `ChatFloodGuard` | 200자 제한, 방에 있어야 말하기 가능, 도배 시 429. 내용은 그대로 저장하고 **화면에 넣을 때 이스케이프**(XSS 방지). |
| `ChatFloodGuard` | 10초에 5번 제한 | `ChatService` | 메모리 `Map<회원, Deque<시각>>` | **슬라이딩 윈도우** 알고리즘. `synchronized` 로 동시 요청 안전. 테스트 있음. |
| `EventLogger` | **[데이터 수집기]** `event_log` 한 줄 기록 | `PresenceService`, `FocusService`, `TaskService` | `EventLogRepository` | ENTER/LEAVE/FOCUS_START/FOCUS_END/CHEER/AWAY_START/AWAY_END. 통계의 **원재료**. |
| `TaskService` | 하는 일 카드 + 응원 | `TaskApiController` | `TaskPostRepository`, `CheerRepository`, `EventLogger` | 응원의 `refId` = **받은 사람 id** → 통계에서 "받은 응원 수" 계산. 자기 카드에는 응원 불가. |
| `RoomFileService` | 자료실 업·다운로드 | `FileApiController` | `RoomFileRepository`, `FileStorageService` | DB 에는 **정보만**(원래 이름, 저장 이름, 크기), 내용은 디스크. 올린 사람/방장만 삭제. |
| `FileStorageService` | 디스크 저장/읽기/삭제 | `RoomFileService`, `MemberService`, `RoomService` | `uploads/rooms`, `uploads/avatars` | **위험 확장자 차단**(exe, bat, sh, js, html, svg, php …). 저장 이름 = `UUID.확장자` (덮어쓰기·경로 공격 방지). `startsWith(root)` 로 폴더 밖 접근 차단. |
| `InviteService` | 초대장 | `InviteApiController`, `InvitePageController` | `RoomInviteRepository`, `RoomMemberRepository` | 유효 7일, 8글자 코드. 수락 = `room_member` 등록. |
| `TimetableService` | 10분 하루 표 계산 + 공유 | `TimetableApiController`, `TimetablePageController`, `MyPageController` | Focus/Visit/Away/Shared Repository, `TimetableBuilder` | 통계 프로그램과 **같은 계산기(`TimetableBuilder`)** 를 씀 → 결과가 같음. 켜져 있는 타이머도 "지금까지" 반영. |
| `StatsQueryService` | 가공 테이블 읽어서 화면용으로 정리 | 통계·마이·홈·방 화면, API | `DailyStat`, `RoomHourlyStat`, `MemberBadge`, `DailyAlchemyStat` Repository | 주간 랭킹, 기숙사 컵, 히트맵(0~4단계), 물약 경제. 기록 없는 날은 0으로 채움. |
| `AlchemyService` | 물약 공방: 채집→조합→판매/구매 | `AlchemyApiController`, `MyPageController` | `MemberRepository`, `InventoryRepository`, `AlchemyLogRepository`, `GatherCooldowns` | 품질 0~100 → 등급: 85↑ **완벽(2병)**, 50↑ 좋음, 20↑ 평범, 20 미만 **실패**(재료는 사라지고 실패한 물약). 모든 행동을 `alchemy_log` 에. |
| `GatherCooldowns` | 채집 쿨타임 (메모리) | `AlchemyService` | `ConcurrentHashMap` | **서버가 판정**. 재시작하면 초기화(게임이라 괜찮음). |
| `PositionStore` | 3D 위치 (메모리) | `PresenceService` | `ConcurrentHashMap` | 1초마다 바뀌는 값이라 **DB 에 안 넣음**. |
| `CodeGenerator` | 짧은 무작위 코드 | `InviteService`, `TimetableService`, `SignupCodeService` | `SecureRandom` | 헷갈리는 글자(0, O, 1, l) 제외. 패키지 전용(`final class`, public 아님). |

---


### 🆕 v10 입학식(온보딩) 파일 한눈에

| 파일 | 역할 | 누가 부르나 | 누구를 부르나 |
|---|---|---|---|
| `web/OnboardingPageController` | `/welcome`(지금 단계로), `/welcome/character`(GET/PUT), `/welcome/sorting`, `/welcome/wand`, `/welcome/done`(환영 토스트 → `/castle`), `/me/wand` | 브라우저, 가입 직후 `AuthController`, `OnboardingInterceptor` | `OnboardingService`, `MemberService` |
| `api/OnboardingApiController` | `/api/onboarding/state, questions, sorting, wand-options, wand` | `onboarding.js` | `OnboardingService`, `SortingService` |
| `service/OnboardingService` | 단계 확인/넘기기, 배정 저장(한 번 정하면 끝 → 409), 지팡이 검사·저장 | 위 두 컨트롤러 | `MemberService`, `SortingService`, `Member.assignHouse/chooseWand` |
| `service/SortingService` | 답 6개 → 기숙사별 점수 → 최고점. 동점이면 희망 기숙사, 그래도 동점이면 무작위. 희망 기숙사가 있으면 최종 결과는 희망대로(`honored`) | `OnboardingService` | `SortingQuestion` |
| `domain/SortingQuestion` | 질문 6개 × 답 4개 + 답마다 숨은 점수(별·달·새벽·숲) + 모자의 짧은 반응 | `SortingService`, `OnboardingDtos.QuestionView`(점수 빼고) | `House` |
| `domain/Wand` | `@Embeddable` 지팡이(나무·심·길이·색·손잡이, 모두 null 가능) + 선택지 한글 이름·설명 | `Member`, `OnboardingService`, `LookResponse` | — |
| `domain/OnboardingStep` | `CHARACTER → SORTING → WAND`(끝나면 null) + 단계 주소 | `Member`, 인터셉터, 서비스 | — |
| `dto/OnboardingDtos` | 질문/배정 결과/지팡이 요청·응답 record | API, 서비스 | — |

`Member.house` 는 이제 **null 가능**(배정 전). `getHouse()` 를 읽는 곳은 전부 null 을 견디게 고침. `LookResponse` 에 `house`, `wand` 가 추가돼 성/자습실 캐릭터도 지팡이를 들 수 있어요.

## 7. `repository/` — DB 창구

모두 `interface XxxRepository extends JpaRepository<엔티티, Long>` 이에요. **구현 코드를 안 써도** Spring Data JPA 가 자동으로 만들어 줘요.
- 메서드 이름 규칙: `findByUsername`, `existsByCode`, `findFirstByMemberIdAndStatus` → 이름만으로 SQL 생성
- 복잡한 건 `@Query("select ... from 엔티티 ...")` (JPQL, 테이블이 아니라 **클래스 이름** 기준)
- `join fetch` = 연관된 회원/방을 한 번에 가져와 **N+1 문제** 방지
- `@Modifying @Query("delete ...")` = 방 삭제 때 딸린 기록 일괄 삭제

| 파일 | 테이블 | 누가 부르나 | 꼭 알아야 할 메서드 |
|---|---|---|---|
| `MemberRepository` | member | MemberService, LoginMemberService, SignupCodeService, AccountService, PasswordResetService, AlchemyService, StatsAggregator, 초기화 | `findByUsername`, `existsByUsername`, `findByEmailIgnoreCase`·`existsByEmailIgnoreCase` 🆕 |
| `PasswordResetTokenRepository` 🆕 | password_reset_token | PasswordResetService | `findByTokenHash`, `countByMemberAndCreatedAtAfter`(1시간 3번 제한), `findByMemberAndUsedAtIsNull`(남은 링크 무효화) |
| `SignupCodeRepository` 🆕 | signup_code | SignupCodeService | `findByCode`, `existsByCode`, `findAllByOrderByCreatedAtDesc` |
| `StudyRoomRepository` | study_room | RoomService, CastleService, StatsAggregator, 초기화 | `findAllWithOwner`(join fetch), `findCommonRooms`, `findHouseLounge`, `findSecretRoom` |
| `RoomVisitRepository` | room_visit | PresenceService, FocusService, ChatService, CastleService, RoomService, TimetableService, StatsAggregator | `findActiveInRoom`, `countActiveInRoom`, `findByLeftAtIsNullAndLastSeenAtBefore`(자동 퇴장), `findOverlapping`(통계) |
| `FocusSessionRepository` | focus_session | FocusService, PresenceService, CastleService, TimetableService, StatsAggregator, RoomService | `findFirstByMemberIdAndStatus`, `findRunningInRoom`, `findDoneOverlapping`(통계) |
| `AwayPeriodRepository` | away_period | PresenceService, FocusService, TimetableService, StatsAggregator, RoomService | `findFirstByMemberIdAndEndedAtIsNull`, `findOverlapping` |
| `EventLogRepository` | event_log | EventLogger(쓰기), StatsAggregator(읽기), RoomService | `findByOccurredAtBetweenOrderByOccurredAt`, `countByMemberIdAndType` |
| `ChatMessageRepository` | chat_message | ChatService, 초기화, RoomService | `findRecent`(최신 50), `findAfter`(폴링) |
| `TaskPostRepository` | task_post | TaskService, RoomService | `findRecentInRoom`(24시간) |
| `CheerRepository` | cheer | TaskService, RoomService | `findByTaskId`, `deleteByRoomId`(서브쿼리) |
| `RoomFileRepository` | room_file | RoomFileService, RoomService | `findByRoomId` |
| `RoomInviteRepository` | room_invite | InviteService, RoomService | `findByCode` |
| `RoomMemberRepository` | room_member | InviteService, RoomService | `existsByRoomIdAndMemberId`(비공개 방 권한) |
| `SharedTimetableRepository` | shared_timetable | TimetableService | `findByCode`, `findRecent(Pageable)` |
| `InventoryRepository` | inventory | AlchemyService | `findByMemberIdAndItem` |
| `AlchemyLogRepository` | alchemy_log | AlchemyService, StatsAggregator | `sumBrewed`, `findInRange` |
| `SecretDiscoveryRepository` | secret_discovery | CastleService, RoomService, StatsAggregator | `existsByMemberIdAndSecretKey` |
| `DailyStatRepository` | daily_stat (가공) | StatsAggregator, StatsQueryService | `deleteByStatDate`(멱등), `findByStatDateBetween` |
| `RoomHourlyStatRepository` | room_hourly_stat (가공) | StatsAggregator, StatsQueryService | `findByRoomIdAndStatDateBetween` |
| `MemberBadgeRepository` | member_badge (가공) | StatsAggregator, CastleService, StatsQueryService | `existsByMemberIdAndBadge` |
| `DailyTimetableRepository` | daily_timetable (가공) | StatsAggregator | `findByMemberIdAndStatDate` |
| `DailyAlchemyStatRepository` | daily_alchemy_stat (가공) | StatsAggregator, StatsQueryService | `findByStatDateBetween` |

---

## 8. `domain/` — 엔티티(테이블)와 enum

`@Entity` = DB 테이블 한 줄. `ddl-auto: update` 라서 **엔티티를 고치면 테이블이 자동으로 따라 바뀌어요.**
- 연관관계는 전부 `@ManyToOne(fetch = LAZY)` (필요할 때만 읽음)
- 기본 생성자는 `protected` (JPA 전용), 값 변경은 setter 대신 **의미 있는 메서드**(`finish()`, `leave()`, `revoke()`)
- enum 은 `@Enumerated(STRING)` → DB 에 "STAR" 같은 **이름**으로 저장

### 8-1. 원본 데이터 (사용자가 활동하면 쌓이는 것)

| 파일 | 테이블 | 무엇 | 누가 쓰나 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `Member` | member | 회원(마법사) | MemberService 외 거의 전부 | 비밀번호는 BCrypt 해시. `coins` 시작 20골드. `signupCode` = 가입 때 쓴 추천 코드. `look`(AvatarLook) 은 같은 테이블 안 컬럼. 🆕 `email`(비어도 됨, 중복은 서비스에서 검사), `mustChangePassword`(임시 비번 받으면 true), `passwordChangedAt`. 비번은 `changePassword()`/`resetToTemporaryPassword()` 로만 바꿈. |
| `PasswordResetToken` 🆕 | password_reset_token | 비밀번호 재설정 링크 한 장 | PasswordResetService | `tokenHash`(SHA-256, 원문 저장 X), `expiresAt`(30분), `usedAt`(null 이면 유효). `isUsable(now)`. |
| `SignupCode` 🆕 | signup_code | 입학 추천 코드 | SignupCodeService | `isUsable()` = 막히지 않았고 + 횟수 남았고 + 기한 안 지남. `getStatus()` 는 화면 표시용 한글. |
| `StudyRoom` | study_room | 자습실 | RoomService 외 | 정적 팩토리: `common()`(대연회장), `grandLibrary()`, `houseCommon(house)`(휴게실), `secretRoom()`. `common/house/secret` 필드로 방 종류 구분. |
| `RoomVisit` | room_visit | 입장~퇴장 한 번 | PresenceService | `leftAt == null` → 지금 방에 있음. `lastSeenAt` = heartbeat 시각. |
| `FocusSession` | focus_session | 집중 타이머 한 번 | FocusService | `finish()` 에서 초 계산 (0 ~ 4시간으로 자름). |
| `AwayPeriod` | away_period | 자리비움 구간 | PresenceService | 이 시간은 머문 시간·하루 표에서 **빠짐**. |
| `EventLog` | event_log | 원본 이벤트 로그 | EventLogger → StatsAggregator | `refId` = 부가 정보(세션 id, 응원 받은 사람 id). `occurredAt` 인덱스. |
| `ChatMessage` | chat_message | 채팅 한 줄 | ChatService | `talk()` / `system()` 팩토리. SYSTEM 은 member 가 null. 200자로 자름. |
| `TaskPost` | task_post | 지금 하는 일 카드 | TaskService | DOING/DONE, 카테고리, 응원 수. |
| `Cheer` | cheer | 응원 | TaskService | 보낸 사람 + 카드 + 종류 + 메시지. |
| `RoomFile` | room_file | 자료 파일 정보 | RoomFileService | `storedName`(UUID) vs `originalName`(원래 이름) 구분. |
| `RoomInvite` | room_invite | 초대장 | InviteService | `isUsable()` = 취소 X + 만료 전. |
| `RoomMember` | room_member | 비공개 방 출입 등록 | InviteService, RoomService | (방, 회원) 유니크. |
| `SharedTimetable` | shared_timetable | 공유한 하루 표(스냅샷) | TimetableService | 공유 순간의 `slots` 문자열을 복사해 둠. |
| `Inventory` | inventory | 가방 (회원+아이템당 1줄) | AlchemyService | `remove()` 가 모자라면 예외. |
| `AlchemyLog` | alchemy_log | 공방 행동 기록 | AlchemyService → StatsAggregator | GATHER/BREW/SELL/BUY, `coins` 는 판매 +, 구매 −. |
| `SecretDiscovery` | secret_discovery | 비밀 발견 기록 | CastleService | (회원, 비밀) 유니크 → 같은 비밀 두 번 기록 X. |
| `AvatarLook` | (member 안) | 캐릭터 모습 `@Embeddable` | Member, AvatarForm | 비어 있으면 getter 가 기본값을 돌려줌. `look_sparkle`/`look_blush`(Boolean, null=켜짐) = 눈 반짝이·볼터치 켜기. |

### 8-2. 가공 데이터 (통계 프로그램이 만드는 것)

| 파일 | 테이블 | 무엇 | 꼭 알아야 할 포인트 |
|---|---|---|---|
| `DailyStat` | daily_stat | 회원별 하루 요약 (집중 초, 횟수, 최장, 머문 시간, 집중률, 피크 시간, 응원, 연속 일수) | (회원, 날짜) 유니크. `fill()` 에서 집중률 = 집중/머문 시간. |
| `RoomHourlyStat` | room_hourly_stat | 방×날짜×시간 혼잡도 (방문자 수, 동시 접속 최대, 집중 초) | 통계 화면·방 상세의 **히트맵** 재료. |
| `MemberBadge` | member_badge | 얻은 칭호 | (회원, 칭호) 유니크. |
| `DailyTimetable` | daily_timetable | 하루 144칸 문자열 | 글자: S/C/R/A/V/E=종류별 집중, `.`=쉬는 중, `-`=없음. |
| `DailyAlchemyStat` | daily_alchemy_stat | 회원별 하루 물약 경제 | 채집·조합·완벽·실패·판매·구매·번 골드·쓴 골드·비밀·많이 캔 재료. |

### 8-3. enum (값 목록)

| 파일 | 값 | 쓰는 곳 / 포인트 |
|---|---|---|
| `House` | STAR, MOON, DAWN, FOREST (아스트렐·루나리스·오렐리아·실바린) | 색·문장·휴게실 테마(`getTheme()`). 휴게실 출입, 기숙사 컵. |
| `Role` | USER, ADMIN | Security 권한 `ROLE_xxx`. |
| `RoomTheme` | LIBRARY, GREENHOUSE, OBSERVATORY, POTION, GREAT_HALL, GRAND_LIBRARY, *_COMMON 4개, SECRET_CHAMBER, REQUIREMENT | `isSelectable()` = 방 만들 때 고를 수 있는 4개만. room3d.js 가 소품을 바꿈. |
| `RoomVisibility` | PUBLIC, PRIVATE | 비공개는 목록에서 숨김 + 초대장 필요. |
| `TaskCategory` | STUDY(S), CODING(C), READING(R), ASSIGNMENT(A), CREATIVE(V), ETC(E) | 글자 `code` 가 하루 표 칸 글자. |
| `TaskStatus` | DOING, DONE | 카드 상태. |
| `FocusStatus` | RUNNING, DONE | 타이머 상태. |
| `EventType` | ENTER, LEAVE, FOCUS_START, FOCUS_END, CHEER, AWAY_START, AWAY_END | event_log 종류. |
| `ChatType` | TALK, SYSTEM | 사람 말 / 자동 알림. |
| `CheerType` | STAR, OWL, POTION, CANDY | 응원 이모지. |
| `Badge` | FIRST_SPELL, DAWN_OWL, NIGHT_WITCH, HOURGLASS, STREAK_3, STREAK_7, WARM_HEART, BELOVED, SECRET_KEEPER | 규칙은 `StatsAggregator` 에 있음. |
| `CastleSecret` | CHAMBER, REQUIREMENT(방), TOILET_GHOST, PORTRAIT, BLACK_CAT, MOVING_STAIR, RESTRICTED_SECTION | `room=true` 면 숨겨진 방 열쇠. |
| `AlchemyItem` | 재료 10종 + 물약 8종 | 판매가·구매가(0이면 상점에 없음)·색. |
| `AlchemyRecipe` | 물약 7종 조합법 | 재료 목록 + 가마솥 단계 DSL `"ADD X 1|HEAT 2|STIR CW 3"` 를 `parse()` 로 단계 목록으로. |
| `GatherSpotType` | 안뜰 2종, 금지된 숲 4종 | 쿨타임 초 + 가중치 확률 `roll()`. 장소 id 는 `"FOREST_MUSHROOM#3"`. |

---

## 9. `dto/` — 폼 · 요청 · 응답 모양

| 파일 | 역할 | 누가 쓰나 | 꼭 알아야 할 포인트 |
|---|---|---|---|
| `SignupForm` | 회원가입 폼 | AuthController → MemberService | `@NotBlank`, `@Pattern`(아이디 4~20 영숫자, 비번 영문+숫자 8~30), `@AssertTrue`(동의), `signupCode`, 🆕 `email`(`@Email`, 필수). 메시지는 `{valid.xxx}` → 다국어. |
| `ProfileForm` | 내 정보 수정 | MyPageController | `from(Member)` 로 기존 값 채우기. |
| `PasswordChangeForm` 🆕 | 비밀번호 변경/재설정 폼 | AccountController, PasswordResetController | 지금 비번(변경) 또는 `token`(재설정) + 새 비번·확인. 새 비번 규칙은 SignupForm 과 같은 어노테이션. |
| `EmailForm` 🆕 | 이메일 바꾸기 | AccountController | `@Email`, 100자까지. |
| `AvatarForm` | 캐릭터 꾸미기 | MyPageController → MemberService | `toLook()` 으로 AvatarLook 변환. |
| `RoomForm` | 방 만들기/수정 | RoomPageController, RoomApiController | 화면 폼과 JSON 둘 다 같은 클래스. |
| `ApiRequests` | JSON 요청 record 모음 | api/* | `TaskCreate`, `FocusStart`, `ChatSend`, `GatherRequest`, `BrewRequest`, `TradeRequest` … `@Valid` 로 검증. |
| `ApiResponses` | JSON 응답 record 모음 | api/*, 서비스 | `RoomResponse.of(엔티티)` 처럼 **정적 팩토리로 변환**. 비밀번호 같은 필드는 절대 안 나감. |

---

## 10. `exception/` — 예외

| 파일 | 역할 | 누가 던지나/부르나 | 꼭 알아야 할 포인트 |
|---|---|---|---|
| `BusinessException` | 규칙 위반 (기본 400, 409·429 도 지정 가능) | 서비스들 | `new BusinessException(409, "자리가 꽉 찼어요")` |
| `NotFoundException` | 없음 → 404 | 서비스들 | |
| `ForbiddenException` | 권한 없음 → 403 | 서비스들 | |
| `ErrorResponse` | 오류 JSON 모양 record | ApiExceptionHandler | `{status, error, message, fieldErrors, timestamp}` |
| `ApiExceptionHandler` | api 패키지 예외 → JSON | 스프링 (`@RestControllerAdvice(basePackages="com.academy.api")`) | 검증 실패 400 + 칸별 오류, 업로드 초과 413, 쿨타임 429, 형식 오류 400, 메서드 405, 그 외 500(로그 남김). |
| `PageExceptionHandler` | web 패키지 예외 → 에러 화면 | 스프링 (`@ControllerAdvice(basePackages="com.academy.web")`) | `templates/error/404.html` 등에 `message` 를 넘겨 줌. |

---

## 11. `stats/` — 데이터 구성(통계 가공) 프로그램 ⭐

| 파일 | 역할 | 누가 부르나 | 누구를 부르나 | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `StatsAggregator` | 원본 로그 → 가공 테이블 5개 | StatsScheduler, StatsBatchApplication, StatsApiController, DemoDataInitializer | 원본 Repository(읽기) → 가공 Repository(쓰기), TimetableBuilder | ① **구간 자르기**(`splitByHour`, `overlap`): 23:40~00:20 같은 구간을 날짜·시간 칸에 겹친 만큼만. ② **스윕 라인**(`peakConcurrent`): 입장 +1 / 퇴장 −1 을 시간순으로 더해 동시 접속 최대. ③ 연속 일수 = 전날 streak + 1. ④ 칭호 규칙. ⑤ 하루 표. ⑥ 물약 경제. **멱등**: 그날 결과를 지우고 다시 만듦. |
| `TimetableBuilder` | 10분×144칸 하루 표 계산기 | StatsAggregator, TimetableService | 없음 (순수 static) | 칸마다 종류별 집중 초 vs "있었지만 쉼" 초 비교 → 큰 쪽. 5분(300초) 미만이면 `-`. 자리비움은 절대 "있음"이 아님. |
| `StatsScheduler` | 10분마다 어제~오늘 재가공 | 스프링 스케줄러 | `StatsAggregator.aggregate` | 주기는 `academy.stats.interval-ms`(600000). 서버 켜고 1분 뒤 첫 실행. |
| `StatsBatchApplication` | **웹 없이** 통계만 돌리는 별도 프로그램 | Eclipse **Run As → Java Application** (인자 `7` = 최근 7일) | `AcademyApplication` 설정 + `StatsAggregator` | `WebApplicationType.NONE` + 스케줄·데모 끔 → DB 만 열고 가공 후 결과 표를 콘솔에 출력하고 종료. |

---

## 12. 템플릿 (`src/main/resources/templates`)

Thymeleaf HTML. 컨트롤러가 돌려준 이름 = 파일 경로. `th:text="#{키}"` 는 `messages*.properties` 의 다국어 문구.

| 파일 | 누가 그리나 (컨트롤러) | 함께 읽는 JS | 꼭 알아야 할 포인트 |
|---|---|---|---|
| `fragments/layout.html` | (모든 화면이 조각으로 가져다 씀) | `sound.js` (head 에서 defer) | `head(title)`, `nav(active)`, `flash`, `footer` 등 조각. CSRF `<meta>`, `?lang=` 언어 링크, 관리자 메뉴(`sec:authorize="hasRole('ADMIN')"`), `data-house` 기숙사 색. |
| `welcome/character.html` 🆕 | OnboardingPageController | welcome-character.js | 입학 준비 ①. 꾸미기 칸은 `me/avatar.html` 의 칸을 그대로 가져와 씀(조각 선택자). |
| `welcome/ceremony.html` 🆕 | OnboardingPageController (`/welcome/sorting`, `/welcome/wand`, `/me/wand`) | onboarding.js | 입학 준비 ②③ 한 장면. `window.ONBOARD = {stage, mode, me, wand, preferred}`. `mode=change` 면 부엉이 없이 지팡이 창만. |
| `index.html` | HomeController | common.js | 학교 안내 + 등교하기 버튼 + 랭킹. |
| `auth/login.html` | AuthController | common.js | 폼이 `POST /login` → **Spring Security 가 처리**. 🆕 "비밀번호를 잊으셨나요?" 링크. |
| `auth/signup.html` | AuthController | common.js (아이디 중복 실시간 확인) | 추천 코드 칸이 맨 위. `th:field` + `#fields.hasErrors` 로 오류 표시. |
| `admin/codes.html` 🆕 | AdminPageController | common.js | 발급 폼(메모·횟수·기한) + 코드 목록(상태·사용 수) + 사용 중지 버튼. |
| `admin/members.html` 🆕 | AdminMemberController | common.js (+ 복사·확인창 인라인) | 회원 표(아이디·역할 / 이름 / 이메일 / 기숙사(없으면 "배정 전") / 가입일) + 검색 + 임시 비번 버튼(오른쪽 고정). 메일 못 보냈을 때 임시 비번 상자. |
| `me/account.html` 🆕 | AccountController | common.js | 내 정보(읽기 전용) + 이메일 폼 + 비밀번호 폼(`back=account`). |
| `me/password.html` 🆕 | AccountController | common.js | 비밀번호만 바꾸는 화면. 강제 변경이면 배너 "임시 비밀번호로 로그인했어요…". |
| `auth/forgot.html`, `auth/reset.html` 🆕 | PasswordResetController | common.js | 비밀번호 찾기(아이디 또는 이메일) / 새 비밀번호 정하기(만료·사용된 링크면 안내만). |
| `castle.html` | CastlePageController | common.js → alchemy.js → castle.js(module) | `window.CASTLE = {me, from, houseColors}` 로 서버 값 전달, three.js 는 importmap. |
| `rooms/list.html` | RoomPageController | common.js | 대연회장 카드 + 휴게실 4 + 일반 방 목록 + 검색. |
| `rooms/form.html` | RoomPageController | common.js | 만들기/수정 겸용 (`editing`), 수정 시 숨은 `_method=put`. |
| `rooms/detail.html` | RoomPageController | common.js → room3d.js(module) + room.js | `window.ROOM = {id, theme, meId, running, categories…}`. 3D 방 + 오른쪽 노트(하는 일·채팅·자료실·타이머). |
| `me/mypage.html` | MyPageController | common.js, timetable.js | 요약 카드, 14일 막대(`@fmt.percent`), 칭호, 오늘 하루 표(`window.TT_TODAY`). |
| `me/edit.html` | MyPageController | common.js | 프로필 수정(PUT) + 프로필 사진 업로드(multipart). |
| `me/avatar.html` | MyPageController | common.js, avatar-editor.js(module) | 캐릭터 꾸미기 + 3D 미리보기. |
| `stats/index.html` | StatsPageController | common.js | 랭킹, 기숙사 컵 막대, 물약 경제, 히트맵. |
| `timetables/list.html`, `detail.html` | TimetablePageController | common.js, timetable.js | 공유 표 게시판 / 공유 링크. |
| `invites/detail.html` | InvitePageController | common.js | 초대장 보기 + 받기 버튼. |
| `error/400·403·404·500.html`, `error.html` | PageExceptionHandler / 스프링 기본 | — | `${message}` 표시. |

---

## 13. JS (`src/main/resources/static/js`)

| 파일 | 어디서 읽나 | 역할 | 부르는 서버 API | 꼭 알아야 할 포인트 |
|---|---|---|---|---|
| `common.js` | 거의 모든 화면 | `api(method, url, body)` 공통 fetch, `toast()`, `esc()` | (화면마다) `/api/members/check-username` | **CSRF 토큰을 헤더에 실음**, 401 이면 `/login` 으로, 오류면 서버 `message` 로 Error. `esc()` = XSS 방지 이스케이프. |
| `sound.js` 🆕 | layout.html head (모든 화면) | 클릭 "딸깍" 효과음 + 신비로운 배경음악 | 없음 | 음악 파일 없이 **Web Audio API 로 즉석 합성**(오실레이터: 패드 화음 Dm9→B♭maj7→Gm9→Asus4, 종소리, 저음 드론). 브라우저 자동재생 정책 때문에 **첫 클릭/키 입력 때 시작**. 화면 위 버튼으로 음악·효과음 따로 끄기, 설정은 `localStorage`. 탭을 숨기면 멈춤. `window.NocturneSound` 로 노출. |
| `castle.js` | castle.html (module) | 성 탐험 3D: 격자 지도, 걷기, 문, 비밀, 미니맵, 채집 장소 | `GET /api/castle`(10초마다), `POST /api/castle/secrets/{key}` | 문 앞에서 E → `location.href='/rooms/{id}'`. 채집·가마솥·상점은 `window.Alchemy` 에 맡김. 가까운 조명 8개만 켜서 가볍게. |
| `alchemy.js` | castle.html (castle.js 보다 먼저) | 가방·가마솥·상점 창 | `/api/alchemy/me, gather, brew, sell, shop, buy` | 429 의 `retryAfterSec` 를 쓰려고 자체 `call()` 사용. `window.Alchemy` 로 castle.js 에 기능 제공. |
| `room.js` | rooms/detail.html | 방 화면 로직 전부 | presence(POST/PUT/DELETE), chat, tasks, cheers, files, focus-sessions, positions, invites | 주기: 채팅 **2초**, 사람·카드 **5초**, 위치 **1초**, 자료 **15초**, heartbeat **30초**. 창 닫으면 `pagehide` + `keepalive` 로 퇴장. 3D 와는 `window` 이벤트(`presence`, `positions`, `chat-bubble`, `my-move`)로 대화. |
| `room3d.js` | rooms/detail.html (module) | 픽셀 3D 자습실 | (`RESTRICTED_SECTION` 비밀 1개만 직접 POST) | 테마별 소품, 내 캐릭터 WASD/클릭 이동 → `my-move` 이벤트 → room.js 가 서버로. 다른 사람 위치는 `positions` 이벤트로 받음. |
| `wizard.js` | castle.js, room3d.js, avatar-editor.js (+ 입학식 화면) 가 import | 복셀 치비 마법사 `buildWizard(THREE, look, {house, uncolored, pose, wand, shadows})` | 없음 | 머리:몸≈1:1, 얼굴은 픽셀 텍스처(`CanvasTexture`+NearestFilter, 모양별 캐시). 부위별로 상자를 한 지오메트리로 합쳐(정점 색) 가볍다. `group.userData`: `setHouse(key|null,{animate})`(샤랄라 1.6초), `update(dt)`, `setPose('stand'|'sit')`, `seatHeight`=0.42, `setWand`, `rightHand`, `playWave`, `blink`. 기숙사별 교복 색 `HOUSE_UNIFORM`, house=null → 무채색 교복. API 전체는 파일 맨 위 주석. |
| `onboarding.js` 🆕 | welcome/ceremony.html (module) | 입학식 3D: 연회장·의자에 앉은 내 캐릭터·말하는 모자(입이 움직임)·대화창(타자)·배정 발표·부엉이 소포·지팡이 고르기 창 | `GET /api/onboarding/questions`, `POST /api/onboarding/sorting`, `GET /api/onboarding/wand-options`, `POST /api/onboarding/wand` | 점수는 서버에만. 클릭/Enter/Space = 다음, 1~4 = 대답, Esc = 건너뛰기. 효과음은 Web Audio 로 즉석 합성(`NocturneSound.prefs.sfx` 꺼져 있으면 무음). |
| `welcome-character.js` 🆕 | welcome/character.html | 캐릭터 만들기 미리보기 (교복 색 없음) | 없음 | 폼 전체를 읽어서 다시 그림 → 꾸미기 칸이 늘어도 그대로 동작. |
| `wizard-compat.js` 🆕 | onboarding.js, welcome-character.js | wizard.js 연결 도우미 + 지팡이 3D 모형 `buildWandMesh` | 없음 | 새 wizard.js(`userData.setHouse/setWand/setPose/rightHand/seatHeight/update`)가 있으면 그대로 쓰고, 없으면 **다시 만들기·회색 교복·손 근처에 지팡이 붙이기**로 대신함. |
| `avatar-editor.js` | me/avatar.html | 꾸미기 폼이 바뀔 때마다 3D 미리보기 | 없음 | 드래그로 회전. |
| `timetable.js` | 마이페이지, 하루 표 화면 | 144칸 표 그리기, 공유, 박수, 삭제 | `/api/members/me/timetable`, `/api/timetables…` | `slots` 문자열 한 글자 = 10분. |
| `lib/three.*.js` | importmap `"three"` | Three.js 라이브러리 (외부) | — | 인터넷 없이도 동작하게 로컬에 둠. |

---

## 14. 설정 파일

| 파일 | 꼭 알아야 할 것 |
|---|---|
| `application.yml` | `academy.name/tagline`(사이트 이름), `upload-dir: uploads`, `demo.enabled`(기본 false), `stats.interval-ms: 600000`, SQLite `data/academy.db` + **커넥션 1개**(SQLite 는 동시 쓰기 1명), `ddl-auto: update`, `hiddenmethod` 켜기, 업로드 10MB, `messages` 다국어, 로그 `logs/academy.log`. 🆕 `spring.mail.*` = `MAIL_HOST/PORT/USERNAME/PASSWORD` 환경 변수(비우면 메일 끔), `academy.mail.from`=`MAIL_FROM`, `academy.base-url`. |
| `application-prod.yml` | 배포용 설정 (DEPLOY.md 참고). 🆕 `academy.base-url: ${BASE_URL}` (메일 속 링크 주소). |
| `messages.properties` / `messages_ko.properties` / `messages_en.properties` | 화면 문구·검증 메시지. 키는 같고 값만 언어별. `?lang=en` 으로 영어. |
