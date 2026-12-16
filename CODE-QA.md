# 코드 구조 예상 질문과 답 (발표용 한 장 정리)

> 답할 때는 **"어느 파일을 열어 보여 줄지"**까지 같이 말하면 좋아요. 각 답 끝의 📂가 Eclipse에서 열 파일이에요.
> 더 자세한 내용은 CODE-MAP.md(파일별 역할)와 FLOW.md(요청 흐름 그림)에 있어요.

---

## 1. 전체 구조

**Q. 프로젝트 구조를 설명해 보세요.**
A. `com.academy` 아래를 역할별로 나눴어요.
```
브라우저 ──▶ web/ (화면 컨트롤러, HTML)  ┐
          └▶ api/ (REST 컨트롤러, JSON)  ┴─▶ service/ (규칙·트랜잭션) ─▶ repository/ (JPA) ─▶ SQLite
                                                   │
                                     domain/ (엔티티 = 테이블), dto/ (폼·요청·응답 모양)
   config/ (보안·인터셉터·초기 데이터)   exception/ (전역 예외 처리)   stats/ (통계 가공 프로그램)
```
📂 CODE-MAP.md 0장 그림

**Q. 3계층을 왜 나눴어요? 컨트롤러에서 바로 DB 쓰면 안 돼요?**
A. 컨트롤러는 **요청 받고 응답 고르기만**, 규칙(권한, 검증, 계산)은 **서비스**, DB 접근은 **리포지토리**에만 둬서 한 곳만 고치면 되게 했어요. 같은 규칙을 화면(`web/`)과 REST(`api/`)가 **같은 서비스**로 함께 써요. 예: 방 입장 권한은 `RoomService` 한 곳에서만 검사.
📂 `web/RoomPageController` ↔ `api/RoomApiController` → 둘 다 `service/RoomService`

**Q. `web`과 `api` 패키지를 왜 따로 뒀어요?**
A. 돌려주는 게 달라서예요. `web`은 Thymeleaf 화면 이름(String)을 돌려주는 `@Controller`, `api`는 JSON을 돌려주는 `@RestController`. 예외 처리도 패키지 기준으로 나눠서 **api 쪽은 JSON 에러**, **web 쪽은 에러 화면**이 나가요.
📂 `exception/ApiExceptionHandler` (`basePackages = "com.academy.api"`), `exception/PageExceptionHandler` (`"com.academy.web"`)

**Q. 숫자로 보면 규모가 어느 정도예요?**
A. Java 약 130개 파일: 컨트롤러 31개(web + api), 서비스 25개, 리포지토리 20여 개, 테이블 23개(원본 18 + 통계 가공 5). JUnit 테스트 52개.

---

## 2. 스프링 기본

**Q. 의존성 주입은 어떻게 했어요?**
A. 전부 **생성자 주입**이에요. `@Autowired` 필드 주입을 쓰지 않아서 `final`로 둘 수 있고, 테스트에서 Mockito 가짜 객체를 생성자로 바로 넣을 수 있어요.
📂 `service/SignupCodeService` 생성자 ↔ `test/.../SignupCodeServiceTest`

**Q. 트랜잭션은 어디에 걸었어요?**
A. **서비스 계층**에만요. 클래스에 `@Transactional(readOnly = true)`를 기본으로 두고, 쓰기 메서드에만 `@Transactional`을 따로 붙였어요. 예: 회원가입은 "추천 코드 사용 처리 + 회원 저장"이 한 트랜잭션이라, 가입이 실패하면 코드 사용도 같이 취소돼요.
📂 `service/MemberService.signup()`

**Q. Lombok은 왜 안 썼어요?**
A. Eclipse에서 Lombok 플러그인을 따로 설치하지 않아도 바로 열리게 하려고요. getter를 직접 썼어요. 같은 이유로 `@PathVariable("id")`처럼 **이름을 항상 명시**했어요(컴파일 옵션 `-parameters` 없이도 동작).

**Q. 설정 파일은 왜 properties가 아니라 YAML이에요?**
A. properties는 한글이 깨질 수 있어서, 사이트 이름·설명 같은 한글 설정을 `application.yml`에 뒀어요. 배포용 값은 `application-prod.yml`에서 환경변수(`DB_PATH`, `PORT`, `MAIL_*`)로 받아요.

---

## 3. DB · JPA

**Q. 테이블은 직접 만들었어요?**
A. SQL을 직접 안 썼어요. 엔티티 클래스(`domain/`)를 보고 JPA가 `ddl-auto: update`로 만들고, 컬럼이 늘면 자동으로 추가해요. 예외 하나: SQLite는 NOT NULL을 풀 수 없어서 `config/SchemaUpgrader`가 그 부분만 고쳐요.

**Q. 왜 SQLite예요?**
A. 과제가 .db 파일 제출이라 **파일 하나**로 끝나는 DB가 맞았어요. 동시에 한 명만 쓸 수 있는 DB라 커넥션 풀을 1개로 맞췄어요(`maximum-pool-size: 1`).

**Q. 연관관계는 어떻게 맺었어요? `@OneToMany`는요?**
A. **`@ManyToOne(fetch = LAZY)` 단방향만** 썼고 `@OneToMany`는 일부러 안 썼어요. 양쪽에서 서로를 들고 있으면 무한 참조·불필요한 조회가 생기기 쉬워서, 필요한 목록은 리포지토리 쿼리로 가져와요. EAGER는 0개예요.

**Q. N+1 문제는요?**
A. 목록 화면처럼 연관 객체를 꼭 같이 쓰는 곳은 리포지토리에 `join fetch` 쿼리를 따로 만들었어요(11곳). 그리고 `open-in-view: false`로 꺼서, 화면을 그리다가 몰래 쿼리가 나가지 않게 했어요.
📂 `repository/StudyRoomRepository`

**Q. 꾸미기 값이나 지팡이는 테이블이 따로 있어요?**
A. 아니요. `@Embeddable`(`AvatarLook`, `Wand`)로 만들어서 **member 테이블 안의 컬럼 묶음**으로 저장해요. 회원과 1:1이고 따로 조회할 일이 없어서요.

**Q. 엔티티를 그대로 JSON으로 내보내요?**
A. 아니요. 응답은 `dto/ApiResponses`의 **record**로 바꿔서 내보내요. 비밀번호 같은 필드가 실수로 나가지 않고, LAZY 객체 직렬화 오류도 피할 수 있어요. 요청도 `dto/ApiRequests` record + `@Valid`로 검증해요.

---

## 4. 보안 · 로그인

**Q. 로그인은 어떻게 처리해요?**
A. 로그인 POST는 **Spring Security가 직접** 처리해요. `security/LoginMemberService`가 아이디로 회원을 찾아 `LoginMember`(UserDetails)로 바꿔 주고, 비밀번호는 BCrypt로 비교해요.
📂 `config/SecurityConfig` (어떤 주소를 누가 볼 수 있는지 한 곳에 모아 둠)

**Q. 회원/비회원/관리자 구분은요?**
A. `SecurityConfig.authorizeHttpRequests`에서 주소별로 정해요. 비회원은 안내·방 목록·통계만, 성·방 입장은 로그인 필요, `/admin/**`은 `ROLE_ADMIN`만 가능해요. REST 주소는 로그인 화면으로 보내지 않고 **401**을 돌려줘요.

**Q. 화면에서 버튼만 숨기면 되는 거 아니에요?**
A. 화면은 보여 주기만 하고 **진짜 검사는 서버**에서 해요. 예: 잠긴 방은 주소를 직접 쳐도 `RoomService`가 403, 채집 쿨타임은 서버(`GatherCooldowns`)가 429, 기숙사 배정 점수는 `SortingService`만 알아요.

**Q. 인터셉터는 어디에 썼어요?**
A. 두 곳이에요. ① `OnboardingInterceptor`: 입학식(캐릭터·배정·지팡이)을 안 끝낸 회원을 그 단계로 돌려보냄. ② `PasswordChangeInterceptor`: 임시 비밀번호로 들어온 회원을 비밀번호 변경 화면으로 보냄. 둘 다 API 요청에는 403 JSON을 줘요.
📂 `config/WebConfig.addInterceptors`, `config/AccountWebConfig`

**Q. 비밀번호 분실은 어떻게 해요?**
A. 실제 서비스 방식으로, 본인이 요청하면 30분짜리 1회용 링크를 메일로 보내요. 토큰은 **SHA-256 해시로만** 저장하고, 계정이 있든 없든 같은 문구를 보여 줘서 아이디를 추측할 수 없게 했어요. 관리자 임시 비밀번호는 보조 수단이고, 받은 사람은 로그인하자마자 바꿔야 해요.
📂 `service/PasswordResetService`

---

## 5. 예외 · 검증 · 로깅

**Q. 예외 처리 구조는요?**
A. 서비스에서 `BusinessException(상태코드, 메시지)`과 그 자식(`NotFoundException` 404, `ForbiddenException` 403)을 던지면, 전역 처리기가 받아서 **api는 `{status, error, message}` JSON**, **web은 에러 페이지**로 바꿔요. 컨트롤러마다 try-catch를 쓰지 않아요.

**Q. 입력 검증은요?**
A. 폼은 `SignupForm` 같은 DTO에 `@NotBlank`, `@Pattern`, `@Size`, `@Email`을 붙이고 `@Valid` + `BindingResult`로 받아서, 틀리면 입력값을 그대로 둔 채 폼으로 돌아가요. 아이디 중복·코드 유효성처럼 DB를 봐야 하는 건 컨트롤러/서비스에서 추가로 검사해요.

**Q. 로그는요?**
A. SLF4J(Logback)로 가입·입장·채집·임시 비밀번호 발급 같은 중요한 일을 남겨요. **비밀번호와 토큰은 절대 로그에 안 남겨요.** 사용자 행동 기록은 따로 `event_log` 테이블에 쌓아서 통계 원본으로 써요.

---

## 6. 가산점 파트

**Q. 데이터 구성 프로그램은 어디서 어떻게 돌아요?**
A. `stats/StatsAggregator`가 원본 로그(`event_log`, `room_visit`, `focus_session`, `alchemy_log`, `secret_discovery`)를 하루 단위로 **구간 자르기**와 **스윕 라인**으로 가공해 `daily_stat`, `room_hourly_stat`, `member_badge`, `daily_alchemy_stat`, `daily_timetable`에 저장해요. 웹 서버 안에서 10분마다(`StatsScheduler`) 돌고, `StatsBatchApplication`으로 **웹 없이 단독 실행**도 돼요. 몇 번을 다시 돌려도 결과가 같게(지우고 다시 씀) 만들었어요.

**Q. 3D는 DB랑 어떻게 연결돼요?**
A. Three.js 코드(`static/js`)는 DB를 모르고 **REST API로 받은 JSON만** 그려요. 예: `castle.js`가 `GET /api/castle`로 문·인원 정보를 받아 그림. 그래서 "DB와 무관한 별도 프로그램"이에요. 캐릭터는 `wizard.js` 하나를 성·방·꾸미기·입학식이 같이 써요.

**Q. 실시간은 웹소켓이에요?**
A. 폴링이에요(채팅 2초, 사람 목록 5초). 구현이 단순하고 SQLite·작은 규모에 충분해요. 채팅은 `after=마지막 id`로 **새 메시지만** 받아요.

---

## 7. 테스트

**Q. 테스트는 뭘 했어요?**
A. JUnit 52개예요. 서비스 규칙은 Mockito로 DB 없이(`SignupCodeServiceTest`, `SortingServiceTest`, `PasswordResetServiceTest` 등), 통계 알고리즘은 순수 계산으로(`StatsAggregatorTest`, `TimetableBuilderTest`), 에러 응답은 MockMvc로(`ApiErrorPathTest`: 400/404/405/429 JSON 확인) 검사해요.
📂 Eclipse에서 `src/test/java` 우클릭 → Run As → JUnit Test
