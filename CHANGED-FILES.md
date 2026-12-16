# v10 바뀐 파일 목록 (2026-12-16)

이 압축 파일 안의 `magic-academy` 폴더를 내 프로젝트 폴더 위에 그대로 덮어쓰면 돼요. 지울 파일은 없어요.

## 새로 생긴 파일 (48개)
- `CODE-MAP.md`
- `FLOW.md`
- `src/main/java/com/academy/api/OnboardingApiController.java`
- `src/main/java/com/academy/config/AccountWebConfig.java`
- `src/main/java/com/academy/config/OnboardingInterceptor.java`
- `src/main/java/com/academy/config/PasswordChangeInterceptor.java`
- `src/main/java/com/academy/config/SchemaUpgrader.java`
- `src/main/java/com/academy/domain/OnboardingStep.java`
- `src/main/java/com/academy/domain/PasswordResetToken.java`
- `src/main/java/com/academy/domain/SignupCode.java`
- `src/main/java/com/academy/domain/SortingQuestion.java`
- `src/main/java/com/academy/domain/Wand.java`
- `src/main/java/com/academy/dto/EmailForm.java`
- `src/main/java/com/academy/dto/OnboardingDtos.java`
- `src/main/java/com/academy/dto/PasswordChangeForm.java`
- `src/main/java/com/academy/repository/PasswordResetTokenRepository.java`
- `src/main/java/com/academy/repository/SignupCodeRepository.java`
- `src/main/java/com/academy/service/AccountService.java`
- `src/main/java/com/academy/service/MailService.java`
- `src/main/java/com/academy/service/OnboardingService.java`
- `src/main/java/com/academy/service/PasswordPolicy.java`
- `src/main/java/com/academy/service/PasswordResetService.java`
- `src/main/java/com/academy/service/SignupCodeService.java`
- `src/main/java/com/academy/service/SortingService.java`
- `src/main/java/com/academy/web/AccountController.java`
- `src/main/java/com/academy/web/AdminMemberController.java`
- `src/main/java/com/academy/web/AdminPageController.java`
- `src/main/java/com/academy/web/OnboardingPageController.java`
- `src/main/java/com/academy/web/PasswordResetController.java`
- `src/main/resources/static/css/onboarding.css`
- `src/main/resources/static/js/onboarding.js`
- `src/main/resources/static/js/sound.js`
- `src/main/resources/static/js/welcome-character.js`
- `src/main/resources/static/js/wizard-compat.js`
- `src/main/resources/templates/admin/codes.html`
- `src/main/resources/templates/admin/members.html`
- `src/main/resources/templates/auth/forgot.html`
- `src/main/resources/templates/auth/reset.html`
- `src/main/resources/templates/me/account.html`
- `src/main/resources/templates/me/password.html`
- `src/main/resources/templates/welcome/ceremony.html`
- `src/main/resources/templates/welcome/character.html`
- `src/main/resources/templates/welcome/parts.html`
- `src/test/java/com/academy/config/OnboardingInterceptorTest.java`
- `src/test/java/com/academy/service/AccountServiceTest.java`
- `src/test/java/com/academy/service/PasswordResetServiceTest.java`
- `src/test/java/com/academy/service/SignupCodeServiceTest.java`
- `src/test/java/com/academy/service/SortingServiceTest.java`

## 내용이 바뀐 파일 (코드·화면)
- `DEPLOY.md`
- `GUIDE.md`
- `data/academy.db`
- `pom.xml`
- `src/main/resources/application-prod.yml`
- `src/main/resources/application.yml`
- `src/main/resources/messages.properties`
- `src/main/resources/messages_en.properties`
- `src/main/resources/messages_ko.properties`
- `src/main/resources/static/css/house.css`
- `src/main/resources/static/css/style.css`
- `src/main/resources/static/js/avatar-editor.js`
- `src/main/resources/static/js/castle.js`
- `src/main/resources/static/js/room3d.js`
- `src/main/resources/static/js/wizard.js`
- `src/main/resources/templates/auth/login.html`
- `src/main/resources/templates/auth/signup.html`
- `src/main/resources/templates/castle.html`
- `src/main/resources/templates/fragments/layout.html`
- `src/main/resources/templates/index.html`
- `src/main/resources/templates/me/avatar.html`
- `src/main/resources/templates/me/edit.html`
- `src/main/resources/templates/me/mypage.html`
- `src/main/resources/templates/rooms/detail.html`
- `src/main/resources/templates/stats/index.html`
- `Dockerfile` (Railway 오류 고친 버전, 아직 안 올렸다면)
- `src/main/java/com/academy/config/CommonRoomInitializer.java`
- `src/main/java/com/academy/config/DemoDataInitializer.java`
- `src/main/java/com/academy/config/SecurityConfig.java`
- `src/main/java/com/academy/config/WebConfig.java`
- `src/main/java/com/academy/domain/AvatarLook.java`
- `src/main/java/com/academy/domain/House.java`
- `src/main/java/com/academy/domain/Member.java`
- `src/main/java/com/academy/domain/RoomTheme.java`
- `src/main/java/com/academy/dto/ApiResponses.java`
- `src/main/java/com/academy/dto/AvatarForm.java`
- `src/main/java/com/academy/dto/SignupForm.java`
- `src/main/java/com/academy/repository/MemberRepository.java`
- `src/main/java/com/academy/security/LoginMember.java`
- `src/main/java/com/academy/service/CastleService.java`
- `src/main/java/com/academy/service/MemberService.java`
- `src/main/java/com/academy/service/RoomService.java`
- `src/main/java/com/academy/service/StatsQueryService.java`
- `src/main/java/com/academy/web/AuthController.java`
- `src/main/java/com/academy/web/NavModelAdvice.java`
- `src/main/java/com/academy/web/RoomPageController.java`

## 맨 위 설명 주석만 바뀐 Java 파일 (104개)
코드는 그대로이고, 클래스 위에 `역할 / 누가 부르나 / 누구를 부르나` 세 줄만 붙었어요. 안 덮어써도 동작은 같아요.

AcademyApplication.java, api/AlchemyApiController.java, api/CastleApiController.java, api/ChatApiController.java, api/FileApiController.java, api/FocusApiController.java, api/InviteApiController.java, api/MemberApiController.java, api/PresenceApiController.java, api/RoomApiController.java, api/StatsApiController.java, api/TaskApiController.java, api/TimetableApiController.java, config/PasswordConfig.java, config/SchedulingConfig.java, config/SiteInfo.java, domain/AlchemyItem.java, domain/AlchemyLog.java, domain/AlchemyRecipe.java, domain/AwayPeriod.java, domain/Badge.java, domain/CastleSecret.java, domain/ChatMessage.java, domain/ChatType.java, domain/Cheer.java, domain/CheerType.java, domain/DailyAlchemyStat.java, domain/DailyStat.java, domain/DailyTimetable.java, domain/EventLog.java, domain/EventType.java, domain/FocusSession.java, domain/FocusStatus.java, domain/GatherSpotType.java, domain/Inventory.java, domain/MemberBadge.java, domain/Role.java, domain/RoomFile.java, domain/RoomHourlyStat.java, domain/RoomInvite.java, domain/RoomMember.java, domain/RoomVisibility.java, domain/RoomVisit.java, domain/SecretDiscovery.java, domain/SharedTimetable.java, domain/StudyRoom.java, domain/TaskCategory.java, domain/TaskPost.java, domain/TaskStatus.java, dto/ApiRequests.java, dto/ProfileForm.java, dto/RoomForm.java, exception/ApiExceptionHandler.java, exception/BusinessException.java, exception/ErrorResponse.java, exception/ForbiddenException.java, exception/NotFoundException.java, exception/PageExceptionHandler.java, repository/AlchemyLogRepository.java, repository/AwayPeriodRepository.java, repository/ChatMessageRepository.java, repository/CheerRepository.java, repository/DailyAlchemyStatRepository.java, repository/DailyStatRepository.java, repository/DailyTimetableRepository.java, repository/EventLogRepository.java, repository/FocusSessionRepository.java, repository/InventoryRepository.java, repository/MemberBadgeRepository.java, repository/RoomFileRepository.java, repository/RoomHourlyStatRepository.java, repository/RoomInviteRepository.java, repository/RoomMemberRepository.java, repository/RoomVisitRepository.java, repository/SecretDiscoveryRepository.java, repository/SharedTimetableRepository.java, repository/StudyRoomRepository.java, repository/TaskPostRepository.java, security/LoginMemberService.java, service/AlchemyService.java, service/ChatFloodGuard.java, service/ChatService.java, service/CodeGenerator.java, service/EventLogger.java, service/FileStorageService.java, service/FocusService.java, service/GatherCooldowns.java, service/InviteService.java, service/PositionStore.java, service/PresenceService.java, service/RoomFileService.java, service/TaskService.java, service/TimetableService.java, stats/StatsAggregator.java, stats/StatsBatchApplication.java, stats/StatsScheduler.java, stats/TimetableBuilder.java, web/CastlePageController.java, web/HomeController.java, web/InvitePageController.java, web/MyPageController.java, web/StatsPageController.java, web/TimetablePageController.java, web/ViewHelper.java
