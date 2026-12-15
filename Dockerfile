# ════════════════════════════════════════════════
#  노크턴 도커 이미지 (Railway / Fly.io / 내 서버 어디서든 같은 방식으로 실행)
#  1단계: Maven 으로 JAR 만들기  →  2단계: JRE 만 있는 작은 이미지에서 실행
# ════════════════════════════════════════════════

# ── 1단계: 빌드 ──
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B clean package -DskipTests

# ── 2단계: 실행 ──
FROM eclipse-temurin:17-jre
ENV TZ=Asia/Seoul \
    SPRING_PROFILES_ACTIVE=prod \
    DB_PATH=/data/academy.db \
    UPLOAD_DIR=/data/uploads \
    LOG_FILE=/data/logs/academy.log \
    JAVA_OPTS="-Xmx384m -Dfile.encoding=UTF-8"

# 루트가 아닌 사용자로 실행 + 데이터 폴더 미리 만들기 (SQLite 는 폴더를 직접 만들지 않음)
RUN groupadd --system app && useradd --system --gid app --home /app app \
 && mkdir -p /app /data/uploads /data/logs && chown -R app:app /app /data
WORKDIR /app
COPY --from=build /src/target/*.jar /app/app.jar
USER app

# DB·업로드·로그가 저장되는 곳. 플랫폼에서 여기에 "볼륨(영구 디스크)"을 붙인다
VOLUME ["/data"]
EXPOSE 8080

# 상태 확인: 8080 포트가 열려 있는지 (JRE 이미지엔 wget/curl 이 없을 수 있어 bash 로 확인)
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/${PORT:-8080}' || exit 1

# 볼륨이 붙은 뒤에도 하위 폴더가 있도록 한 번 더 만들고 시작
CMD ["sh", "-c", "mkdir -p /data/uploads /data/logs && exec java $JAVA_OPTS -jar /app/app.jar"]
