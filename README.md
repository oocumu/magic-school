# 노크턴 (Nocturne)

밤의 마법 학교 컨셉의 온라인 모각작 사이트 · 웹프로그래밍 기말 프로젝트

- Eclipse: File → Import → Maven → Existing Maven Projects → 이 폴더 선택 (Java 17)
- 실행: `src/main/java/com/academy/AcademyApplication.java` → Run As → Java Application (STS 가 있으면 Spring Boot App) → http://localhost:8080
- 통계 가공 프로그램 단독 실행: `src/main/java/com/academy/stats/StatsBatchApplication.java` → Run As → Java Application
- 테스트: 프로젝트 우클릭 → Run As → Maven test (또는 `mvn test`, 28개)
- 시연 계정: `luna` / `magic1234` (성의 비밀 3개 찾은 상태), 관리자 `admin` / `admin1234`
- DB 파일: `data/academy.db` (지우고 실행하면 시연 데이터로 다시 만들어져요)

주요 기능: 3D 성 탐험(복도·대계단·천문탑·대도서관·숨은 방), 자습실·기숙사 휴게실, 집중 타이머·하루 표·통계,
물약 공방(채집 → 가마솥 조합 → 상점 판매), 한국어/English.
