# 🔄 FLOW — 이렇게 굴러가요

> "브라우저가 뭘 보내면 → 누가 받아서 → 누구한테 넘기고 → 어느 테이블에 쓰고 → 뭘 돌려주는지"를
> 기능별로 따라가 보는 문서예요. 그림은 Eclipse 에서도 보이게 **글자(ASCII)** 로 그렸고, 아래에 mermaid 그림도 붙였어요.
>
> - 파일 하나하나의 역할 표는 👉 [CODE-MAP.md](CODE-MAP.md)
> - 화살표 읽는 법: `A ──▶ B` = A 가 B 를 부른다 / 보낸다.  `[table]` = SQLite 테이블.

목차
- [0. 전체 지도](#0-전체-지도)
- [a. 앱 시작](#a-앱-시작)
- [b. 추천 코드 발급 → 회원가입 → 로그인](#b-추천-코드-발급--회원가입--로그인)
- [c. 성(/castle) 화면과 방 입장](#c-성castle-화면과-방-입장)
- [d. 방 안: 타이머 · 채팅 · presence](#d-방-안-타이머--채팅--presence)
- [e. 파일 업로드 / 다운로드](#e-파일-업로드--다운로드)
- [f. 데이터 구성(통계 가공) 프로그램](#f-데이터-구성통계-가공-프로그램)
- [g. 물약 공방: 채집 → 조합 → 판매](#g-물약-공방-채집--조합--판매)
- [h. 예외 처리 흐름](#h-예외-처리-흐름)
- [i. 다국어 (?lang=en)](#i-다국어-langen)
- [발표 때 한 문장 요약](#발표-때-한-문장-요약)

---

## 0. 전체 지도

```
┌──────────────────────────── 브라우저 ────────────────────────────┐
│  HTML 화면 (Thymeleaf 가 그린 것)     JS (castle.js, room.js ...)  │
│        │ 주소 이동 / 폼 전송                 │ fetch('/api/...') JSON │
└────────┼────────────────────────────────────┼──────────────────────┘
         ▼                                    ▼
┌──────────────────────────────────────────────────────────────────┐
│ SecurityConfig (필터 체인): 로그인? 관리자? CSRF 토큰 맞나?          │
│   - 화면 주소인데 로그인 안 함 → /login 으로 보냄                     │
│   - /api/** 인데 로그인 안 함  → 401 (JS 가 /login 으로 이동)         │
└──────────────────────────────────────────────────────────────────┘
         ▼                                    ▼
┌─────────────────────┐              ┌─────────────────────┐
│ web/*PageController │              │ api/*ApiController  │
│  Model 에 값 담기    │              │  @Valid 로 JSON 검사 │
│  "rooms/detail" 반환 │              │  DTO(record) 반환    │
└─────────┬───────────┘              └──────────┬──────────┘
          └──────────────┬──────────────────────┘
                         ▼
              ┌──────────────────────┐   권한·규칙 검사, 원본 로그 기록
              │ service/*Service     │──────────────▶ EventLogger ──▶ [event_log]
              └──────────┬───────────┘
                         ▼
              ┌──────────────────────┐
              │ repository/*Repository│  (Spring Data JPA 가 SQL 생성)
              └──────────┬───────────┘
                         ▼
              ┌──────────────────────┐
              │ SQLite data/academy.db│  member, study_room, room_visit, focus_session ...
              └──────────┬───────────┘
                         │ (10분마다 / 단독 실행)
                         ▼
              ┌──────────────────────┐        ┌──────────────────────┐
              │ stats/StatsAggregator│──────▶ │ daily_stat 등 가공 표  │──▶ StatsQueryService ──▶ 통계/마이페이지
              └──────────────────────┘        └──────────────────────┘

 돌아가는 길:  화면 컨트롤러 → templates/*.html → HTML    /    API 컨트롤러 → JSON → JS 가 화면 갱신
 오류가 나면:  서비스가 throw → ApiExceptionHandler(JSON) 또는 PageExceptionHandler(에러 화면)
```

```mermaid
flowchart TD
  B[브라우저 HTML/JS] --> S[SecurityConfig]
  S --> W[web 화면 컨트롤러]
  S --> A[api REST 컨트롤러]
  W --> SV[service]
  A --> SV
  SV --> R[repository]
  R --> DB[(SQLite academy.db)]
  SV --> EL[EventLogger] --> DB
  DB --> AG[stats/StatsAggregator] --> DB
  W --> T[templates/*.html] --> B
  A --> J[JSON] --> B
```

---

## a. 앱 시작

**한 줄**: `AcademyApplication.main` → 스프링이 부품 조립 → DB 테이블 자동 생성/수정 → (데모 데이터) → 공용 방 준비 → 8080 열림 → 스케줄러 시작.

```
Eclipse: AcademyApplication 우클릭 → Run As → Spring Boot App
   │
   ▼
SpringApplication.run()
   │ 1) application.yml 읽기  (DB 주소 jdbc:sqlite:data/academy.db, 업로드 폴더, 데모 여부 ...)
   │ 2) com.academy 아래 @Component/@Service/@Controller/@Repository 전부 만들기 (생성자 주입)
   │      └─ FileStorageService 생성자: uploads/rooms, uploads/avatars 폴더 만들기
   │ 3) JPA(Hibernate) ddl-auto: update
   │      └─ domain/@Entity 를 보고 SQLite 테이블이 없으면 만들고, 컬럼이 늘었으면 추가
   │ 4) ApplicationRunner 들을 @Order 순서대로 실행
   │      ├─ @Order(1) DemoDataInitializer   (academy.demo.enabled=true 이고 member 가 0명일 때만)
   │      │     admin + 시연 회원 6명 + 방 4개
   │      │     → 14일치 가짜 활동: [room_visit] [focus_session] [event_log] [away_period] [alchemy_log] ...
   │      │     → StatsAggregator.aggregate(14일 전, 오늘)  → [daily_stat] 등 가공 표 채움
   │      └─ @Order(2) CommonRoomInitializer (매번 실행, 없는 것만 만듦)
   │            admin 계정(없으면) → 대연회장 → 기숙사 휴게실 4곳 → 숨겨진 방 2곳 → 대도서관
   │            → [member] [study_room] [chat_message](환영 메시지)
   │ 5) 내장 톰캣 8080 시작
   │ 6) SchedulingConfig(@EnableScheduling) 덕분에 타이머 작업 시작
   │      ├─ PresenceService.sweepStaleVisits()  1분마다 (끊긴 방문 자동 퇴장)
   │      └─ StatsScheduler.run()                10분마다 (어제~오늘 통계 재가공)
   ▼
 http://localhost:8080 접속 가능
```

```mermaid
sequenceDiagram
  participant E as Eclipse
  participant App as AcademyApplication
  participant JPA as Hibernate
  participant Demo as DemoDataInitializer(1)
  participant Common as CommonRoomInitializer(2)
  participant DB as SQLite
  E->>App: main()
  App->>JPA: ddl-auto update
  JPA->>DB: CREATE/ALTER TABLE
  App->>Demo: run() (demo.enabled 일 때)
  Demo->>DB: 시연 회원·방·로그 저장 + 통계 가공
  App->>Common: run()
  Common->>DB: admin·공용 방 (없을 때만)
  App-->>E: Tomcat 8080 started
```

> 💬 **질문 대비**: "DB 테이블은 누가 만들었어요?" → SQL 을 직접 안 썼어요. 엔티티 클래스를 보고 JPA 가 `ddl-auto: update` 로 만들어요.
> "서버를 껐다 켜면 방이 또 생기지 않나요?" → `CommonRoomInitializer` 는 **있는지 먼저 확인**하고 없을 때만 만들어요.

---

## b. 추천 코드 발급 → 회원가입 → 로그인

### b-1. 관리자가 추천 코드 발급 (v10 새 기능)

```
관리자 브라우저  POST /admin/codes  (memo, maxUses=1, days=7, _csrf)
   │
   ▼
SecurityConfig ── "/admin/**" 는 hasRole('ADMIN') ── 아니면 403
   │
   ▼
AdminPageController.issue(me, memo, maxUses, days)
   │
   ▼
SignupCodeService.issue(adminId, ...)                @Transactional
   │  ├─ MemberRepository.findById(adminId) → isAdmin() 다시 확인 (이중 방어)
   │  ├─ maxUses 1~100, days 0~365 검사 (틀리면 BusinessException)
   │  ├─ do { "NOC-" + CodeGenerator.next(6) } while (existsByCode)   ← 겹치지 않을 때까지
   │  └─ SignupCodeRepository.save(new SignupCode(...))  ──▶ [signup_code]
   ▼
redirect:/admin/codes  (flash: newCode="NOC-AB3K9Q")  →  admin/codes.html 이 새 코드를 크게 보여 줌
```

### b-2. 회원가입

```
브라우저  GET /signup  → AuthController.signupForm → auth/signup.html (빈 SignupForm)
   │       (아이디를 칠 때마다 common.js → GET /api/members/check-username → MemberApiController → {"available":true})
   │
   │  POST /signup  (signupCode, username, email, password, passwordConfirm, nickname, house, agree, _csrf)
   ▼
SecurityConfig ── /signup 은 permitAll
   ▼
AuthController.signup(@Valid SignupForm form, BindingResult binding)
   │ 0) @Valid: @NotBlank, @Pattern(아이디·비번 규칙), @AssertTrue(동의) → 틀린 칸은 binding 에 쌓임
   │ 1) signupCodeService.isUsable(code)     ── 미리 확인만 (쓰지는 않음)
   │ 2) form.passwordsMatch()                ── 비번 두 칸 같은지
   │ 3) memberService.isUsernameTaken()      ── 아이디 중복
   │    memberService.isEmailTaken()         ── 이메일 중복 (🆕 v10)
   │ 4) 하나라도 틀리면 → return "auth/signup"   (입력값 유지 + 칸 아래 빨간 글씨)
   ▼
MemberService.signup(form)                              @Transactional  ← 아래 전부 한 묶음
   │  ├─ existsByUsername → 있으면 BusinessException(409)
   │  ├─ SignupCodeService.consume(code)
   │  │     findByCode(normalize(code)) → isUsable()? → code.use()  (useCount + 1)  ──▶ [signup_code]
   │  ├─ new Member(username, passwordEncoder.encode(password), nickname, house)   ← BCrypt 해시
   │  ├─ member.setSignupCode(code), member.changeEmail(소문자 이메일)
   │  └─ MemberRepository.save(member)  ──▶ [member]
   │     (중간에 예외가 나면 코드 사용 처리까지 전부 롤백)
   ▼
request.login(아이디, 비번)  → 바로 로그인 → redirect:/welcome/character   (실패하면 예전처럼 /login)
```
(v10) 가입 때 기숙사는 **선택**: 기본 "🎩 모자에게 맡길게요" / "직접 고를래요" → `preferredHouse` 로만 저장, `house` 는 null.

### b-2½. 입학식 (v10 온보딩): 캐릭터 → 말하는 모자 → 부엉이 소포 → 지팡이

```
모든 요청 ─▶ OnboardingInterceptor ── 준비가 덜 끝났으면 ─▶ 화면: 302 지금 단계 / API: 403 JSON
                                     (Member.currentOnboardingStep: CHARACTER → SORTING → WAND → null)
① GET /welcome/character ─ OnboardingPageController ─▶ welcome/character.html + welcome-character.js (교복 색 없음)
   PUT /welcome/character ─▶ OnboardingService.saveCharacter ─▶ MemberService.changeLook, step=SORTING
② GET /welcome/sorting ─▶ welcome/ceremony.html + onboarding.js (연회장, 의자에 앉은 캐릭터, 머리 위 말하는 모자)
   onboarding.js ── GET  /api/onboarding/questions  (글자만, 점수 없음)
                 ── POST /api/onboarding/sorting {answers:[0..3 ×6]}
                        ─▶ OnboardingService.sort ─▶ SortingService.sort (점수 합 → 최고점/동점 처리)
                        ─▶ Member.assignHouse(house)  step=WAND   (다시 보내면 409: 결과는 최종)
                 ◀── {house, label, color, …}  → "흠… 흐음…" 카메라 다가감 → 발표 배너 + 반짝이 + wiz.setHouse(house,{animate})
③ (같은 장면, 주소만 /welcome/wand 로) 부엉이가 어둠 속에서 나타나 곡선으로 날아와 소포(갈색 종이+끈+기숙사 색 봉랍)를 손에 툭
   → 오른쪽에서 "지팡이 고르기" 창이 밀려 들어옴 ── GET /api/onboarding/wand-options
   "이 지팡이로 할게요" ── POST /api/onboarding/wand ─▶ OnboardingService.saveWand ─▶ Member.chooseWand  step=null
   "🏰 학교 생활 시작하기" ─▶ GET /welcome/done ─▶ flash 토스트 "🌙 루나리스 기숙사에 온 걸 환영해요!" ─▶ /castle
나중에: 마이페이지 "내 지팡이" ─▶ /me/wand (같은 창, 부엉이 없이) ─▶ 같은 POST /api/onboarding/wand
새로고침: /welcome 이 지금 단계로 보내 줘서 그 자리부터 이어짐. 시연 회원(luna 등)은 기숙사·지팡이가 있어 통과.
```

### b-3. 로그인 (우리가 만든 컨트롤러가 아니라 Spring Security 가 처리)

```
브라우저  POST /login (username, password, _csrf)      ← auth/login.html 폼
   │
   ▼
Spring Security 필터 (SecurityConfig.formLogin 설정대로)
   │  ├─ LoginMemberService.loadUserByUsername(username)
   │  │      MemberRepository.findByUsername ──▶ [member]
   │  │      → new LoginMember(member)   (id, 아이디, 비번 해시, 닉네임, ROLE_USER/ROLE_ADMIN)
   │  ├─ BCrypt 로 입력 비번 vs 저장된 해시 비교
   │  ├─ 성공 → 세션(JSESSIONID 쿠키)에 LoginMember 저장 → redirect /castle
   │  └─ 실패 → redirect /login?error
   ▼
이후 모든 컨트롤러:  @AuthenticationPrincipal LoginMember me  →  me.getId() 로 "누가" 요청했는지 앎
로그아웃: POST /logout → 세션 삭제 → /?logout
```

```mermaid
sequenceDiagram
  participant Admin as 관리자
  participant User as 새 학생
  participant AC as AuthController
  participant MS as MemberService
  participant SCS as SignupCodeService
  participant Sec as Spring Security
  participant LMS as LoginMemberService
  participant DB as SQLite
  Admin->>SCS: POST /admin/codes → issue()
  SCS->>DB: INSERT signup_code (NOC-XXXXXX)
  User->>AC: POST /signup (코드, 아이디, 비번...)
  AC->>SCS: isUsable(코드)
  AC->>MS: signup(form)
  MS->>SCS: consume(코드) → useCount+1
  MS->>DB: INSERT member (BCrypt 비번)
  AC-->>User: redirect /login
  User->>Sec: POST /login
  Sec->>LMS: loadUserByUsername
  LMS->>DB: SELECT member
  Sec-->>User: 세션 쿠키 + redirect /castle
```

> 💬 **질문 대비**: "비밀번호는 어떻게 저장해요?" → `BCryptPasswordEncoder` 로 해시. 같은 비번도 salt 때문에 매번 다른 값.
> "추천 코드를 두 번 쓰면?" → `maxUses` 만큼만 `use()` 되고, 넘으면 `isUsable()=false` → "이미 쓸 수 없는 추천 코드예요 (모두 사용)".


### b-4. 비밀번호를 잊었을 때 ① 관리자가 임시 비밀번호 발급 → 로그인 → 강제 변경 (🆕 v10)

```
관리자  GET /admin/members?q=luna  → AdminMemberController.list → AccountService.members (관리자 확인) → admin/members.html
   │
   │  "🔑 임시 비밀번호" 버튼 (확인창)  POST /admin/members/{id}/temp-password
   ▼
AccountService.issueTempPassword(adminId, id)                     @Transactional
   │  ├─ requireAdmin(adminId)                    ── 서비스에서도 한 번 더 (이중 방어)
   │  ├─ temp = PasswordPolicy.temporary()        ── SecureRandom 10글자 (0,O,1,l,I 제외, 영문+숫자 보장)
   │  ├─ member.resetToTemporaryPassword(BCrypt(temp))   ──▶ [member] password, must_change_password=true
   │  ├─ MailService.send(member.email, ...)      ── MAIL_HOST 없음 / 이메일 없음 / 실패 → false
   │  └─ log.info("관리자 admin → 회원 luna (전달: 메일|관리자 화면)")   ← 비밀번호는 로그에 없음
   ▼
메일 보냄 → 토스트 "메일로 보냈어요"
못 보냄  → flash tempResult → admin/members.html 에 임시 비번 상자 (📋 복사, 새로고침하면 사라짐)

학생  POST /login (luna / 임시비번) → LoginMemberService → new LoginMember(member)  ← mustChangePassword=true 복사
   ▼  redirect /castle
PasswordChangeInterceptor.preHandle (AccountWebConfig 가 등록, 모든 요청 앞)
   │  ├─ 화면 요청  → redirect /me/password   (배너: "임시 비밀번호로 로그인했어요. 새 비밀번호로 바꿔 주세요.")
   │  └─ /api/** → 403 {"error":"PASSWORD_CHANGE_REQUIRED","message":...}
   ▼
POST /me/password (currentPassword=임시, newPassword, newPasswordConfirm)
AccountController.changePassword → AccountService.changePassword
   │  ├─ BCrypt.matches(지금 비번)?  → PasswordPolicy.check(가입과 같은 규칙)
   │  └─ member.changePassword(BCrypt(new))  ──▶ must_change_password=false, password_changed_at=now
   ▼
me.setMustChangePassword(false)  (세션도 풀림) → redirect /castle  → 이제 모든 화면 정상
```

### b-5. 비밀번호를 잊었을 때 ② 스스로 재설정 링크 받기 (실제 서비스 방식, 🆕 v10)

```
로그인 화면 "비밀번호를 잊으셨나요?" → GET /password/forgot (permitAll)
   │  POST /password/forgot (identifier = 아이디 또는 이메일)
   ▼
PasswordResetService.request(identifier)                          @Transactional
   │  ├─ '@' 있으면 findByEmailIgnoreCase, 없으면 findByUsername
   │  ├─ 회원 없음 / 이메일 없음                → 조용히 끝
   │  ├─ 최근 1시간 링크 3개 이상               → 조용히 끝 (도배 방지)
   │  ├─ 메일 꺼짐(MAIL_HOST 없음)             → INFO 로그만 (토큰은 만들지도, 남기지도 않음)
   │  ├─ raw = 32바이트 무작위(Base64URL)  →  [password_reset_token] 에는 SHA-256(raw) 만 저장, 30분 뒤 만료
   │  └─ MailService.send(email, "${BASE_URL}/password/reset?token=raw")
   ▼
redirect /password/forgot  → 언제나 같은 문구 "등록된 메일이 있으면 재설정 링크를 보냈어요"  ← 계정이 있는지 숨김

메일 속 링크  GET /password/reset?token=raw  → isValid(raw)? (해시로 찾기 + 안 썼고 + 안 지났나) → auth/reset.html
   │  POST /password/reset (token, newPassword, newPasswordConfirm)
   ▼
PasswordResetService.reset
   │  ├─ 해시로 토큰 찾기 → 만료/사용됨이면 "링크가 만료됐거나 이미 사용됐어요"
   │  ├─ PasswordPolicy.check → member.changePassword(BCrypt)  (임시 비번 표시도 풀림)
   │  └─ 이 토큰 + 같은 회원의 남은 토큰 전부 usedAt=now  (1회용)
   ▼
redirect /login  ("새 비밀번호로 바꿨어요. 이제 로그인해 주세요.")
```

> 💬 **질문 대비**: "왜 토큰을 해시로 저장해요?" → DB 가 새어도 링크를 다시 만들 수 없게 (비밀번호를 BCrypt 로 저장하는 것과 같은 이유).
> "관리자가 비밀번호를 정해서 알려 주는 건 안전해요?" → 관리자가 평문을 보게 되므로 **임시**로만, 로그인하자마자 바꾸게 강제해요. 실제 서비스는 b-5 처럼 본인 메일로 1회용 링크를 보내는 방식이 기본이에요.

---

## c. 성(/castle) 화면과 방 입장

**핵심**: 화면 틀은 **화면 컨트롤러**가, 살아 있는 데이터(문 목록·인원)는 **JS 가 REST API 로** 따로 받아요.

```
① 화면 틀 받기
브라우저 GET /castle(?from=3)
   ▼
SecurityConfig (로그인 필요)
   ▼
CastlePageController.castle(me, from)
   │  MemberService.get(me.id)        ──▶ [member]
   │  CastleService.houseColors()     (enum House 에서 색만)
   ▼
templates/castle.html
   │  <script> window.CASTLE = { me:{닉네임, 기숙사, 모습...}, from:3, houseColors:{...} } </script>
   │  common.js → alchemy.js → castle.js(module, three.js import)
   ▼
② castle.js 가 데이터 받기 (처음 + 10초마다)
castle.js  api('GET', '/api/castle')
   ▼
CastleApiController.view(me)  ──▶  CastleService.view(memberId)
   │  ├─ 대연회장, 대도서관          StudyRoomRepository.findCommonRooms   ──▶ [study_room]
   │  ├─ 기숙사 휴게실 4곳           findHouseLounge(h)
   │  ├─ 마법사들이 만든 방          RoomService.list(memberId)  (비공개는 방장/초대받은 사람만)
   │  ├─ 숨겨진 방                  SecretDiscoveryRepository.exists…  (찾은 것만 문 생성) ──▶ [secret_discovery]
   │  └─ 문마다 door():
   │        RoomService.canAccess() → locked / lockReason("다른 기숙사의 휴게실이에요" ...)
   │        RoomVisitRepository.countActiveInRoom()   → 지금 인원   ──▶ [room_visit]
   │        FocusSessionRepository.findRunningInRoom() → 집중 중 수 ──▶ [focus_session]
   ▼
JSON { myHouse, doors:[{roomId, name, kind, locked, occupancy, focusing, capacity ...}], secrets:[...] }
   ▼
castle.js: 문 위에 이름·인원·🔒 표시, 미니맵 갱신

③ 비밀 발견 (이스터에그)
castle.js  POST /api/castle/secrets/PORTRAIT
   ▼ CastleApiController.discover → CastleService.discover
   │   처음이면 SecretDiscoveryRepository.save ──▶ [secret_discovery]
   │   방 비밀이면 MemberBadge(SECRET_KEEPER) ──▶ [member_badge]
   ▼ 201(처음) / 200(이미 찾음)

④ 문 앞에서 E 키 → 방 입장
castle.js: location.href = '/rooms/' + roomId
   ▼
RoomPageController.detail(id, me)
   │  RoomService.getAccessible(me.id, id)   ── 못 들어가면 ForbiddenException → 403 화면
   │  RoomService.getResponse, FocusService.running(켜진 타이머), StatsQueryService.roomHeatmapLevels
   ▼
templates/rooms/detail.html   window.ROOM = { id, theme, meId, running, categories ... }
   │  common.js → room3d.js(3D 방) + room.js(데이터)
   ▼
room.js: POST /api/rooms/{id}/presence  (→ d 단계로)
```

```mermaid
sequenceDiagram
  participant B as 브라우저
  participant CPC as CastlePageController
  participant CJS as castle.js
  participant CAC as CastleApiController
  participant CS as CastleService
  participant RS as RoomService
  participant DB as SQLite
  B->>CPC: GET /castle
  CPC-->>B: castle.html (window.CASTLE)
  loop 10초마다
    CJS->>CAC: GET /api/castle
    CAC->>CS: view(me)
    CS->>RS: list / canAccess
    CS->>DB: count room_visit, running focus_session
    CAC-->>CJS: {doors, secrets}
  end
  CJS->>B: location.href=/rooms/{id}
```

> 💬 **질문 대비**: "잠긴 방은 화면에서만 막아요?" → 아니요. 화면(castle.js)은 🔒만 보여 주고, **진짜 검사는 서버** `RoomService.getAccessible()` 에서 해요. 주소를 직접 쳐도 403.

---

## d. 방 안: 타이머 · 채팅 · presence

방 화면(`room.js`)은 **여러 개의 타이머**로 서버와 계속 대화해요.

```
room.js 주기표
  입장 즉시   POST   /api/rooms/{id}/presence           → 입장
  30초마다    PUT    /api/rooms/{id}/presence           → heartbeat ("아직 있어요")
   5초마다    GET    /api/rooms/{id}/presence, /tasks   → 사람 목록·하는 일 카드
   2초마다    GET    /api/rooms/{id}/chat?after=lastId  → 새 채팅만
   1초마다    GET    /api/rooms/{id}/positions          → 3D 위치 (메모리)
  15초마다    GET    /api/rooms/{id}/files              → 자료실
  나갈 때     DELETE /api/rooms/{id}/presence           → 퇴장 (창을 닫으면 pagehide + keepalive)
```

### d-1. 입장 / heartbeat / 퇴장 (presence)

```
room.js  POST /api/rooms/3/presence
   ▼
PresenceApiController.enter  ──▶  PresenceService.enter(memberId, roomId)      @Transactional
   │  ├─ 이미 이 방에 있음? → touch() 만 하고 200
   │  ├─ RoomService.getAccessible()           (권한 없으면 403)
   │  ├─ countActiveInRoom >= 정원? → BusinessException(409 "자리가 꽉 찼어요")
   │  ├─ 다른 방에 있던 방문은 close() (자동 퇴장)
   │  ├─ RoomVisitRepository.save(new RoomVisit)   ──▶ [room_visit]  (leftAt = null → "지금 있음")
   │  ├─ EventLogger.record(ENTER)                  ──▶ [event_log]
   │  └─ ChatService.system("○○ 님이 들어왔어요")    ──▶ [chat_message]
   ▼
201 + 지금 있는 사람 목록 JSON  →  room.js: window 이벤트 'presence' 발사 → room3d.js 가 아바타 추가

퇴장 close():  켜진 타이머 끄기(FocusService) → 자리비움 닫기 → PositionStore.remove
              → visit.leave(at) → EventLogger(LEAVE) → ChatService.system("나갔어요")

창을 그냥 닫아 heartbeat 가 끊기면?
PresenceService.sweepStaleVisits()  @Scheduled(1분마다)
   └─ lastSeenAt 이 120초보다 오래된 방문 → "마지막 신호 시각"으로 close()
```

### d-2. 집중 타이머 (모래시계)

```
room.js  POST /api/rooms/3/focus-sessions  {"label":"자료구조 정리","category":"STUDY"}
   ▼
SecurityConfig ─▶ FocusApiController.start(@Valid FocusStart)
   ▼
FocusService.start(memberId, roomId, label, category)          @Transactional
   │  ├─ RoomVisitRepository.findFirst…LeftAtIsNull  → 방에 없으면 409
   │  ├─ 이미 RUNNING 타이머가 있으면 409
   │  ├─ 자리비움 중이었으면 AwayPeriod.end() + EventLogger(AWAY_END)
   │  ├─ now = LocalDateTime.now()   ← ★ 브라우저 시각이 아니라 서버 시계
   │  ├─ FocusSessionRepository.save(new FocusSession(... RUNNING))  ──▶ [focus_session]
   │  ├─ EventLogger.record(FOCUS_START, refId=세션id)                 ──▶ [event_log]
   │  └─ ChatService.system("○○ 님이 공부 집중을 시작했어요")          ──▶ [chat_message]
   ▼
201 Created  Location: /api/focus-sessions/15   body: FocusResponse JSON

끝내기: PUT /api/focus-sessions/15 {"status":"DONE"}
   ▼ FocusApiController.finish → FocusService.finish
   │  ├─ 내 타이머인가? (아니면 403)   이미 끝났나? (409)
   │  ├─ session.finish(now) → focusSeconds 계산 (0 ~ 4시간으로 자름) ──▶ [focus_session] status=DONE
   │  └─ EventLogger.record(FOCUS_END)                                 ──▶ [event_log]
   ▼
200 FocusResponse  → room.js: 응원 이펙트, 다음 통계 가공 때 daily_stat 에 반영
```

### d-3. 채팅 (폴링)

```
보내기: room.js POST /api/rooms/3/chat {"content":"안녕!"}
   ▼ ChatApiController.send ─▶ ChatService.send
   │   getAccessible → 방에 있나(409) → 빈 글/200자 초과(400) → ChatFloodGuard 10초 5번(429)
   │   ChatMessageRepository.save(ChatMessage.talk)  ──▶ [chat_message]
   ▼ 201

받기: room.js 2초마다 GET /api/rooms/3/chat?after=128
   ▼ ChatApiController.list ─▶ ChatService.list
   │   after 없음/0 → findRecent(최신 50개, 뒤집어서 오래된 순)
   │   after 있음   → findAfter(id > 128) 만
   ▼ JSON 배열 → room.js 가 esc()로 이스케이프해서 붙임 + 3D 말풍선('chat-bubble' 이벤트)
```

### d-4. 3D 위치 · 자리비움

```
room3d.js 내 캐릭터 이동 ─(window 'my-move' 이벤트)─▶ room.js ─ PUT /api/rooms/3/positions/me
   ▼ PresenceService.updatePosition → PositionStore (메모리, DB 아님)
room.js 1초마다 GET /positions → 'positions' 이벤트 → room3d.js 가 다른 사람을 부드럽게 이동

자리비움: PUT /api/rooms/3/presence/status {"status":"AWAY"}
   ▼ PresenceService.changeStatus
   │  AWAY  : 켜진 타이머 끄기 → AwayPeriod 저장 [away_period] → EventLogger(AWAY_START) → 시스템 채팅
   │  ACTIVE: AwayPeriod.end → EventLogger(AWAY_END)
   └─ 이 구간은 하루 표·머문 시간에서 빠짐
```

```mermaid
sequenceDiagram
  participant RJ as room.js
  participant PAC as PresenceApiController
  participant PS as PresenceService
  participant FAC as FocusApiController
  participant FS as FocusService
  participant EL as EventLogger
  participant DB as SQLite
  RJ->>PAC: POST presence
  PAC->>PS: enter()
  PS->>DB: INSERT room_visit
  PS->>EL: ENTER → event_log
  RJ->>FAC: POST focus-sessions
  FAC->>FS: start()
  FS->>DB: INSERT focus_session (RUNNING, 서버 시각)
  FS->>EL: FOCUS_START
  RJ->>FAC: PUT focus-sessions/{id} DONE
  FAC->>FS: finish()
  FS->>EL: FOCUS_END
  RJ->>PAC: DELETE presence
  PAC->>PS: leave() → close()
  PS->>EL: LEAVE
```

> 💬 **질문 대비**: "왜 웹소켓 안 썼어요?" → 폴링이 구현이 단순하고 SQLite·작은 규모에 충분해요. 채팅은 `after=마지막 id` 로 **새 것만** 받아서 가벼워요.
> "타이머 시간을 조작하면?" → 시작·종료 시각을 **서버가** 찍어요. 브라우저는 "시작/끝" 신호만 보내요.

---

## e. 파일 업로드 / 다운로드

```
업로드
room.js  FormData{file} → api('POST', '/api/rooms/3/files', form)   (multipart/form-data, CSRF 헤더)
   ▼
SecurityConfig (로그인) ─▶ 스프링 multipart: 10MB 넘으면 MaxUploadSizeExceededException → 413
   ▼
FileApiController.upload(roomId, @RequestParam("file") MultipartFile)
   ▼
RoomFileService.upload(memberId, roomId, file)                     @Transactional
   │  ├─ RoomService.getAccessible()        (그 방에 들어갈 수 있는 사람만)
   │  ├─ FileStorageService.store(file, "rooms")
   │  │     ├─ 빈 파일? → 400
   │  │     ├─ 확장자 꺼내기 → BLOCKED(exe, bat, cmd, sh, ps1, vbs, js, mjs, jsp, html, htm, xhtml, svg, php)? → 400
   │  │     ├─ 저장 이름 = UUID + ".확장자"     (원래 이름을 쓰지 않음 → 덮어쓰기·../ 경로 공격 방지)
   │  │     ├─ target.startsWith(root) 확인    (uploads 폴더 밖으로 못 나가게)
   │  │     └─ Files.copy → 디스크 uploads/rooms/3f2a...pdf
   │  └─ RoomFileRepository.save(RoomFile{원래 이름, 저장 이름, 타입, 크기}) ──▶ [room_file]
   ▼
201 Created  Location: /api/files/{id}   body: FileResponse

다운로드
브라우저 <a href="/api/files/7">  →  FileApiController.download(7)
   ▼ RoomFileService.download → downloadCount + 1 ──▶ [room_file]
   │                          → FileStorageService.load("rooms", 저장 이름)  (없으면 404)
   ▼
200  Content-Disposition: attachment; filename*=UTF-8''한글이름.pdf   + 파일 내용(Resource)

삭제: DELETE /api/files/7 → 올린 사람 or 방장만 (아니면 403) → 디스크 삭제 + DB 삭제 → 204
```

```mermaid
flowchart LR
  RJ[room.js FormData] --> FAC[FileApiController]
  FAC --> RFS[RoomFileService]
  RFS --> RS[RoomService.getAccessible]
  RFS --> FSS[FileStorageService.store]
  FSS -->|확장자 차단, UUID 이름| DISK[(uploads/rooms)]
  RFS --> REPO[RoomFileRepository] --> DB[(room_file)]
```

> 💬 **질문 대비**: "파일을 DB 에 넣었어요?" → 아니요. **내용은 디스크, 정보(이름·크기·누가)만 DB**. 일반적인 방식이고 DB 가 가벼워져요.
> "악성 파일은?" → 실행·스크립트 확장자 차단 + 저장 이름을 UUID 로 바꿔서 원래 이름으로 실행되지 않게.

---

## f. 데이터 구성(통계 가공) 프로그램 ⭐

**핵심 아이디어**: 사용자가 활동할 때는 **원본 로그만 쌓고**(빠름), 통계는 **따로 가공해서 결과 테이블에 저장**해요. 화면은 가공 테이블만 읽어요.

```
 ┌───────────── 원본 데이터 (서비스들이 실시간으로 쌓음) ─────────────┐
 │ [event_log]        ← EventLogger   (ENTER/LEAVE/FOCUS_*/CHEER/AWAY_*) │
 │ [room_visit]       ← PresenceService (입장~퇴장 구간)                  │
 │ [focus_session]    ← FocusService    (집중 구간 + 종류)                │
 │ [away_period]      ← PresenceService (자리비움 구간)                   │
 │ [alchemy_log]      ← AlchemyService  (채집/조합/판매/구매)             │
 │ [secret_discovery] ← CastleService   (비밀 발견)                       │
 └──────────────────────────────┬────────────────────────────────────┘
                                │  누가 돌리나?
      ┌─────────────────────────┼──────────────────────────────┐
      │ StatsScheduler           │ StatsBatchApplication        │ StatsApiController
      │ 10분마다 aggregate(어제,오늘) │ Eclipse Run As → Java App  │ POST /api/stats/aggregations (관리자)
      │ (웹 서버 안에서)            │ 웹 없이 DB 만 열고 1번 실행    │ aggregateAll()
      └─────────────────────────┴──────────────┬───────────────┘
                                               ▼
                     StatsAggregator.aggregate(from, to)          @Transactional
                       for 날짜 in from..to:
                         aggregateDay(day)
                           ① 그날 결과 먼저 삭제 (deleteByStatDate)   ← 멱등: 몇 번 돌려도 같은 결과
                           ② 그날과 "겹치는" 구간 읽기 (findOverlapping, findDoneOverlapping)
                           ③ 구간 자르기 splitByHour / overlap
                                 23:40~00:20 집중 → 오늘 23시 칸 20분 + 내일 0시 칸 20분
                           ④ 머문 시간 = 방문 ∩ 그날 − 자리비움
                           ⑤ event_log 에서 횟수 세기 (ENTER → 방문 수, CHEER → 보낸/받은 응원)
                           ⑥ 연속 일수 streak = 하루 집중 1분 이상이면 전날 streak + 1
                           ⑦ TimetableBuilder.build → 144칸 문자열
                           ⑧ 방×시간 칸마다 스윕 라인 peakConcurrent
                                 입장(+1) 퇴장(−1) 을 시각순 정렬(같은 시각이면 퇴장 먼저) → 누적 최댓값
                         aggregateAlchemyDay(day)  alchemy_log + secret_discovery 합계
                       awardBadges()  규칙 → 새 칭호만 저장
                                               ▼
 ┌───────────── 가공 데이터 (결과 테이블) ─────────────────────────────┐
 │ [daily_stat]         회원×날짜: 집중 초, 횟수, 최장, 머문 시간, 집중률, 피크 시간, 응원, 연속 일수 │
 │ [room_hourly_stat]   방×날짜×시: 방문자 수, 동시 접속 최대, 집중 초                       │
 │ [daily_timetable]    회원×날짜: "----SSSS..CC--..." 144글자                              │
 │ [member_badge]       회원×칭호                                                          │
 │ [daily_alchemy_stat] 회원×날짜: 채집/조합/완벽/실패/판매/구매/골드/비밀/많이 캔 재료         │
 └──────────────────────────────┬────────────────────────────────────┘
                                ▼
                   StatsQueryService (읽기 전용)
     ┌────────────────┬─────────────────┬──────────────────┬───────────────────┐
     ▼                ▼                 ▼                  ▼                   ▼
 weeklyRanking     houseCup         roomHeatmapLevels   summary/daily/badges  economy
 (홈·통계 화면)    (통계 화면)      (통계·방 상세 히트맵) (마이페이지)          (통계 화면 물약 경제)
```

**칭호 규칙** (StatsAggregator 안)
```
FIRST_SPELL  집중 1번 완료          DAWN_OWL    4~7시 집중 10분 이상     NIGHT_WITCH 22~2시 집중 10분 이상
HOURGLASS    하루 3시간 이상        STREAK_3/7  3일/7일 연속              WARM_HEART  응원 10번 보냄
BELOVED      응원 10번 받음         SECRET_KEEPER 숨겨진 방 발견 (이건 CastleService 가 바로 줌)
```

**단독 실행 (발표 시연용)**
```
Eclipse: stats/StatsBatchApplication.java 우클릭 → Run As → Java Application
  (Run Configurations → Arguments 에 7 을 넣으면 최근 7일만)
   │
   ▼ SpringApplicationBuilder(AcademyApplication.class)
       .web(NONE)                          ← 톰캣 안 띄움
       .properties(scheduling=false, demo=false)
   ▼ StatsAggregator.aggregateAll() / aggregate(최근 N일)
   ▼ 콘솔 출력:
     ╔══════════════════════════════════════╗
     ║   🕯️ 노크턴 통계 가공 프로그램 완료 🕯️ ║
     ╚══════════════════════════════════════╝
       기간 / daily_stat N 행 / room_hourly_stat N 행 / daily_alchemy_stat N 행 / 새 칭호 / 걸린 시간
```

```mermaid
flowchart LR
  subgraph 원본
    EL[(event_log)]
    RV[(room_visit)]
    FSn[(focus_session)]
    AP[(away_period)]
    AL[(alchemy_log)]
    SD[(secret_discovery)]
  end
  SCH[StatsScheduler 10분] --> AG
  BAT[StatsBatchApplication] --> AG
  API[POST /api/stats/aggregations] --> AG
  EL & RV & FSn & AP & AL & SD --> AG[StatsAggregator]
  AG --> TB[TimetableBuilder]
  AG --> DS[(daily_stat)]
  AG --> RH[(room_hourly_stat)]
  AG --> MB[(member_badge)]
  TB --> DT[(daily_timetable)]
  AG --> DA[(daily_alchemy_stat)]
  DS & RH & MB & DA --> Q[StatsQueryService] --> V[통계·마이페이지·홈]
```

> 💬 **질문 대비**: "왜 매번 계산 안 하고 테이블에 저장해요?" → 원본 로그는 계속 늘어나서 화면 열 때마다 계산하면 느려져요. **한 번 가공해 두면 화면은 몇 줄만 읽으면 돼요.**
> "같은 날을 두 번 돌리면 데이터가 두 배가 되지 않아요?" → 그날 결과를 **먼저 지우고** 다시 만들어서(멱등) 항상 같아요.
> "자정을 넘긴 집중은?" → `overlap()` 으로 날짜·시간 칸과 **겹친 만큼만** 나눠 담아요. (테스트: `StatsAggregatorTest`)

---

## g. 물약 공방: 채집 → 조합 → 판매

```
castle.js (성 안뜰·금지된 숲 채집 장소 / 가마솥 / 상점 카운터 클릭)
   │  window.Alchemy.gather(spotId) / openBrew() / openShop()
   ▼
alchemy.js  call('POST', '/api/alchemy/...')      (429 의 retryAfterSec 를 읽으려고 자체 fetch)
   ▼
SecurityConfig (로그인) ─▶ AlchemyApiController (@Valid 로 JSON 검사 후 위임만)
   ▼
AlchemyService                                            @Transactional
 ┌─ 채집 gather(memberId, "FOREST_MUSHROOM#3")
 │    GatherSpotType.ofSpot → 없는 장소면 400
 │    GatherCooldowns.secondsLeft > 0 → CooldownException → 429 + Retry-After
 │    type.roll(random) 가중치 뽑기 (독버섯 82 : 반딧불 버섯 18(희귀))
 │    가끔 2개 (25%) → Inventory.add  ──▶ [inventory]
 │    cooldowns.start(쿨타임 초)       (메모리)
 │    AlchemyLog(GATHER)               ──▶ [alchemy_log]
 │
 ├─ 조합 brew(memberId, "FOCUS_POTION", quality)
 │    (quality 0~100 = alchemy.js 가마솥 미니게임 점수: 순서 틀림·불 세기·끓어 넘침에 따라 깎임)
 │    서버가 0~100 으로 자르고, 재료가 모자라면 400 "재료가 모자라요: 라벤더 1개"
 │    재료 removeItem (실패해도 재료는 사라짐)
 │    grade(q): 85↑ 완벽(2병) / 50↑ 좋음 / 20↑ 평범 / 20 미만 실패 → 실패한 물약
 │    Inventory.add(결과) + AlchemyLog(BREW, detail="완벽 92")  ──▶ [inventory] [alchemy_log]
 │
 ├─ 판매 sell(item, qty)   removeItem → Member.addCoins(+판매가×개수) → AlchemyLog(SELL, +coins)
 └─ 구매 buy(item, qty)    상점 물건인가(buyPrice>0) → 골드 충분? → addCoins(−) → addItem → AlchemyLog(BUY, −coins)
   ▼
JSON (GatherResult / BrewResult / SellResult / BuyResult) → alchemy.js 가 가방·골드 갱신
   ▼ (나중에)
StatsAggregator.aggregateAlchemyDay → [daily_alchemy_stat] → 통계 화면 "물약 경제"
```

```mermaid
flowchart LR
  C[castle.js] --> A[alchemy.js] --> AAC[AlchemyApiController] --> AS[AlchemyService]
  AS --> GC[GatherCooldowns 메모리]
  AS --> INV[(inventory)]
  AS --> MEM[(member.coins)]
  AS --> LOG[(alchemy_log)] --> AG[StatsAggregator] --> DAS[(daily_alchemy_stat)]
```

> 💬 **질문 대비**: "쿨타임을 JS 에서만 막으면 우회되지 않아요?" → 쿨타임은 **서버(`GatherCooldowns`)가 판정**하고 429 를 돌려줘요.
> 솔직한 한계: 가마솥 **품질 점수는 브라우저 미니게임 결과**라 서버는 0~100 범위만 검사해요. 재료·골드·가방은 전부 서버가 확인해요.

---

## h. 예외 처리 흐름

서비스는 **문제가 생기면 그냥 예외를 던지고**, 응답 모양은 처리기가 한곳에서 정해요. 그래서 컨트롤러에 try-catch 가 거의 없어요.

```
서비스 안에서                                    어떤 컨트롤러에서 났나?
throw new BusinessException(409, "자리가 꽉 찼어요")      │
throw new NotFoundException("자습실을 찾을 수 없어요")     ├── api 패키지 (REST) ──▶ ApiExceptionHandler  (@RestControllerAdvice)
throw new ForbiddenException("방장만 할 수 있어요")       │        BusinessException   → e.getStatus() (400/409/429)
@Valid 실패 / 형식 오류 / 파일 너무 큼 ...                │        NotFoundException   → 404
                                                       │        ForbiddenException  → 403
                                                       │        CooldownException   → 429 + Retry-After + retryAfterSec
                                                       │        @Valid 실패          → 400 + fieldErrors{칸: 이유}
                                                       │        JSON 깨짐/타입 오류    → 400,  메서드 틀림 → 405
                                                       │        파일 10MB 초과        → 413,  그 외 → 500 (로그 남김)
                                                       │        ▼
                                                       │   {"status":409,"error":"Conflict","message":"자리가 꽉 찼어요",
                                                       │    "fieldErrors":{},"timestamp":"..."}
                                                       │        ▼
                                                       │   common.js api(): !res.ok → throw Error(message) → toast() 빨간 알림
                                                       │
                                                       └── web 패키지 (화면) ──▶ PageExceptionHandler (@ControllerAdvice)
                                                                NotFound → error/404.html, Forbidden → error/403.html,
                                                                Business → error/400.html   (model 의 message 표시)

예외가 아니라 폼 오류는? → 화면 컨트롤러가 BindingResult 로 받아서 같은 폼을 다시 보여 줌 (AuthController, RoomPageController)
로그인 안 함:  /api/** → 401 (SecurityConfig)  → common.js 가 /login 으로 이동
```

```mermaid
flowchart TD
  S[Service throw] --> Q{어느 패키지?}
  Q -->|com.academy.api| AEH[ApiExceptionHandler] --> J[ErrorResponse JSON] --> CJ[common.js toast]
  Q -->|com.academy.web| PEH[PageExceptionHandler] --> E[templates/error/4xx.html]
```

> 💬 **질문 대비**: "왜 처리기가 두 개예요?" → 같은 예외라도 **JS 에는 JSON**, **사람에게는 예쁜 에러 화면**이 필요해서 `basePackages` 로 나눴어요.

---

## i. 다국어 (?lang=en)

```
브라우저  GET /castle?lang=en         (머리줄의 "English" 링크가 ?lang=en 을 붙여 줌)
   ▼
WebConfig.LocaleChangeInterceptor ── 파라미터 이름 "lang" 을 보고 Locale 변경
   ▼
SessionLocaleResolver ── 세션에 Locale.ENGLISH 저장 (다음 페이지부터 ?lang 없어도 영어 유지, 기본은 한국어)
   ▼
컨트롤러는 아무것도 모름 (평소대로 템플릿 이름 반환)
   ▼
Thymeleaf  th:text="#{nav.rooms}"
   ▼
MessageSource (application.yml: spring.messages.basename=messages)
   ├─ ko → messages_ko.properties   nav.rooms=자습실
   ├─ en → messages_en.properties   nav.rooms=Study Rooms
   └─ 없으면 messages.properties (기본)
   ▼
검증 메시지도 같음: SignupForm @NotBlank(message="{valid.username.required}")
   → WebConfig.validator(messageSource) 가 같은 파일에서 언어에 맞게 찾음
JS 문구: castle.html 이 window.I18N = { 'al.bag': '🎒 가방' / '🎒 Bag' ... } 로 미리 채워 alchemy.js 에 전달
```

```mermaid
flowchart LR
  B["GET ?lang=en"] --> I[LocaleChangeInterceptor] --> R[SessionLocaleResolver]
  R --> T["Thymeleaf #{key}"] --> M[messages_en.properties]
```

---

## 발표 때 한 문장 요약

| 기능 | 한 문장 |
|---|---|
| 전체 구조 | 브라우저 → **SecurityConfig** → 컨트롤러(web=화면, api=JSON) → **Service**(규칙) → **Repository**(JPA) → **SQLite** |
| 시작 | `AcademyApplication` 이 켜지면 JPA 가 테이블을 만들고, `CommonRoomInitializer` 가 공용 방을 없을 때만 만든다 |
| 가입 | 관리자가 `SignupCodeService` 로 코드를 발급 → `MemberService.signup` 이 **한 트랜잭션**에서 코드 사용 + BCrypt 저장 |
| 로그인 | 컨트롤러 없이 **Spring Security** 가 `LoginMemberService` 로 회원을 찾아 BCrypt 비교 후 세션에 `LoginMember` 저장 |
| 성 | 화면 틀은 `CastlePageController`, 문 목록은 `castle.js` 가 10초마다 `/api/castle` 로 받는다 |
| 방 | `room.js` 가 presence/chat/tasks/positions 를 주기적으로 주고받고, 모든 행동은 `EventLogger` 로 원본 로그가 된다 |
| 타이머 | 시작·종료 시각은 **서버 시계**로 `focus_session` + `event_log` 에 기록 |
| 파일 | 내용은 디스크(UUID 이름, 위험 확장자 차단), 정보는 `room_file` |
| 통계 | 원본 로그 → `StatsAggregator`(구간 자르기·스윕 라인·멱등) → 가공 테이블 → `StatsQueryService` → 화면 |
| 물약 | `AlchemyService` 가 쿨타임·재료·골드를 서버에서 판정하고 `alchemy_log` 에 남긴다 |
| 예외 | 서비스는 던지기만, `ApiExceptionHandler`(JSON) / `PageExceptionHandler`(화면)가 모양을 정한다 |
| 다국어 | `?lang=en` → 세션 Locale → `messages_en.properties` |
