# 노크턴 실제 서버에 올리기 (처음 해보는 사람용)

> 확인 날짜: 2026-12-15. 요금과 무료 제공량은 자주 바뀌니 올리기 전에 아래 링크에서 한 번 더 확인하세요.

## 0. 먼저 알아둘 네 가지

| 필요한 것 | 왜 필요한가 |
|---|---|
| **JAR 파일 하나** | 서버에는 Eclipse 가 없습니다. 프로젝트 전체를 `magic-academy-1.0.0.jar` 하나로 묶으면 `java -jar` 한 줄로 어디서든 실행됩니다. |
| **사라지지 않는 디스크** | 노크턴은 SQLite 라서 DB 가 `academy.db` 파일 하나입니다. 업로드 파일도 디스크에 저장됩니다. 서버를 재시작하거나 새로 배포할 때 지워지는 임시 디스크에 두면 **모든 가입자·기록이 사라집니다.** 그래서 "볼륨(Volume)"이나 VM 의 디스크가 꼭 필요합니다. |
| **HTTPS** | 로그인 비밀번호가 오가므로 `https://` 주소가 필요합니다. 아래 두 방법 모두 무료로 자동 발급됩니다. |
| **서버는 딱 1대** | SQLite 파일은 한 프로그램만 쓰도록 되어 있습니다. 같은 DB 로 2대 이상 띄우면 `database is locked` 오류가 나거나 데이터가 깨질 수 있습니다. 플랫폼에서 "인스턴스/레플리카 수"는 항상 **1** 로 두세요. |

운영용 설정은 `src/main/resources/application-prod.yml` 에 들어 있습니다. 실행할 때 `prod` 프로필을 켜면 적용되고, 아래 환경변수로 경로를 바꿀 수 있습니다.

| 환경변수 | 기본값 | 뜻 |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | (없음) | `prod` 로 설정해야 운영 설정이 켜짐 |
| `PORT` | 8080 | 서버 포트 (Railway 등은 자동으로 넣어 줌) |
| `DB_PATH` | /data/academy.db | DB 파일 위치. **이 파일이 들어갈 폴더는 미리 있어야 합니다.** |
| `UPLOAD_DIR` | /data/uploads | 업로드 파일 폴더 (자동 생성) |
| `LOG_FILE` | /data/logs/academy.log | 로그 파일 |
| `DEMO_ENABLED` | true | 데모 계정·데모 기록을 만들지 여부. 실제 운영이면 `false` 권장 |
| `COOKIE_SECURE` | true | HTTPS 에서만 로그인 쿠키 전송. https 없이 시험할 때만 `false` |
| `TZ` | (OS) | `Asia/Seoul` 로 두면 기록 시간이 한국 시간 |

---

## 1. JAR 만들기

### Eclipse 에서
1. 프로젝트 우클릭 → **Run As → Maven build…**
2. Goals 칸에 `clean package` 입력 (테스트를 건너뛰려면 아래 Skip Tests 체크)
3. **Run** → Console 에 `BUILD SUCCESS` 가 뜨면 `target/magic-academy-1.0.0.jar` 가 생깁니다. (프로젝트 우클릭 → Refresh 해야 보일 수 있음)

### 터미널에서
```bash
cd magic-academy
mvn clean package          # Maven 이 설치되어 있어야 함 (mvnw 는 들어 있지 않음)
java -jar target/magic-academy-1.0.0.jar --spring.profiles.active=prod
```

내 컴퓨터에서 운영 설정을 시험할 때는 https 가 없으니 이렇게 실행합니다.
```bash
# macOS / Linux
DB_PATH=./data/academy.db UPLOAD_DIR=./data/uploads LOG_FILE=./data/logs/academy.log COOKIE_SECURE=false \
  java -jar target/magic-academy-1.0.0.jar --spring.profiles.active=prod
```
```powershell
# Windows PowerShell
$env:DB_PATH="./data/academy.db"; $env:UPLOAD_DIR="./data/uploads"; $env:LOG_FILE="./data/logs/academy.log"; $env:COOKIE_SECURE="false"
java -jar target/magic-academy-1.0.0.jar --spring.profiles.active=prod
```

---

## 2. 어디에 올릴까? (추천)

| 방법 | 난이도 | 비용 | 추천 상황 |
|---|---|---|---|
| **A. Railway** (Dockerfile 로 자동 배포 + 볼륨) | 쉬움 | 무료 플랜 월 $5 사용량, 볼륨 0.5GB. Hobby 월 $5 | 발표·시연, 친구들과 써 보기 |
| **B. 내 VM** (Oracle Cloud 무료 VM 또는 AWS Lightsail $5) + systemd + Caddy | 중간 | Oracle 무료 / Lightsail 월 $5 | 오래 켜 두고 직접 운영 공부 |
| Render 무료 | — | 무료 | **비추천**: 무료 웹서비스엔 영구 디스크가 없어 재시작 때 DB 가 사라짐 |

---

## 3. 방법 A: Railway (가장 쉬움)

프로젝트 루트의 `Dockerfile` 이 JAR 빌드와 실행을 모두 해 줍니다.

1. 프로젝트를 GitHub 에 올립니다. **`data/`, `uploads/`, `logs/`, `*.db` 는 올리지 마세요.** (`.gitignore` 에 아래 줄을 추가)
   ```
   data/
   uploads/
   *.db
   ```
2. https://railway.com 가입 → **New Project → Deploy from GitHub repo** → 저장소 선택. Railway 가 `Dockerfile` 을 찾아 자동으로 빌드합니다.
   GitHub 저장소 맨 위에 `pom.xml`, `Dockerfile` 이 바로 보여야 합니다. 한 단계 아래 폴더(예: `magic-academy/`) 안에 있다면 서비스 **Settings → Source → Root Directory** 에 그 폴더 이름을 적으세요.
3. 서비스 화면에서 **Volume 추가**, Mount path 를 **`/data`** 로 지정합니다.
4. **Variables** 에 추가
   ```
   SPRING_PROFILES_ACTIVE=prod
   TZ=Asia/Seoul
   DEMO_ENABLED=false       # 시연용 가짜 회원·기록이 필요하면 true
   ADMIN_PASSWORD=나만아는긴비밀번호   # 처음 만들어지는 admin 계정의 비밀번호 (없으면 admin1234)
   REMEMBER_ME_KEY=아무긴문자열        # 로그인 유지 쿠키 서명 키 (재배포해도 로그인 유지)
   ```
   `PORT` 는 Railway 가 알아서 넣어 주므로 따로 넣지 않아도 됩니다. DB/업로드 경로는 Dockerfile 기본값(/data/…)이 볼륨을 가리킵니다.
5. **Settings → Networking → Generate Domain** 을 누르면 `https://….up.railway.app` 주소가 생깁니다.
6. 레플리카(Replicas)는 **1** 그대로 둡니다.
7. 로그 보기: 서비스 → **Deployments → View logs**. `Started AcademyApplication` 이 보이면 성공.

**지금 쓰던 academy.db 를 그대로 올리고 싶다면**
Railway CLI (`npm i -g @railway/cli`, `railway login`, `railway link`) 를 설치한 뒤 `railway ssh` 로 컨테이너에 들어가 확인할 수 있습니다. 파일을 옮기는 가장 단순한 방법은 B 방식(VM)입니다. Railway 에서는 보통 새 DB 로 시작하고 데모 데이터를 쓰는 편이 편합니다.

> Fly.io 를 쓰고 싶다면 `deploy/fly.toml` 을 쓰세요. `fly launch --no-deploy` → `fly volumes create nocturne_data --size 1` → `fly deploy`. 새 계정은 짧은 체험만 있고 기본은 유료입니다.

---

## 4. 방법 B: 내 서버(VM) + systemd + Caddy

### 4-1. VM 만들기
- **Oracle Cloud Always Free**: Ubuntu 22.04/24.04, Ampere A1(ARM) 1 OCPU / 6GB 정도면 충분합니다.
- 또는 **AWS Lightsail** $5 플랜 (Ubuntu).
- 방화벽(보안 목록 / Networking 탭)에서 **TCP 22, 80, 443** 을 열어 둡니다. 8080 은 열 필요가 없습니다.
- 받은 SSH 키로 접속합니다.
  ```bash
  ssh -i ~/Downloads/key.pem ubuntu@<서버IP>
  ```

### 4-2. Java 17 설치와 폴더 준비
```bash
sudo apt update && sudo apt install -y openjdk-17-jre-headless sqlite3
sudo useradd --system --home /opt/nocturne --shell /usr/sbin/nologin nocturne
sudo mkdir -p /opt/nocturne/data/uploads /opt/nocturne/data/logs
sudo chown -R nocturne:nocturne /opt/nocturne
```

### 4-3. JAR (와 기존 DB) 올리기 — 내 컴퓨터에서
```bash
scp -i key.pem target/magic-academy-1.0.0.jar ubuntu@<서버IP>:/tmp/app.jar
scp -i key.pem deploy/nocturne.service deploy/Caddyfile deploy/backup.sh ubuntu@<서버IP>:/tmp/
# (선택) 지금 쓰던 DB 를 그대로 가져가려면
scp -i key.pem data/academy.db ubuntu@<서버IP>:/tmp/academy.db
```
서버에서:
```bash
sudo mv /tmp/app.jar /opt/nocturne/app.jar
sudo mv /tmp/academy.db /opt/nocturne/data/ 2>/dev/null || true
sudo mv /tmp/backup.sh /opt/nocturne/ && sudo chmod +x /opt/nocturne/backup.sh
sudo chown -R nocturne:nocturne /opt/nocturne
```

### 4-4. systemd 로 자동 실행
```bash
sudo mv /tmp/nocturne.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now nocturne
sudo systemctl status nocturne          # active (running) 이면 성공
sudo journalctl -u nocturne -f          # 실시간 로그 (Ctrl+C 로 나가기)
curl -I http://localhost:8080/login     # 200 이 나오면 OK
```
서버가 재부팅되거나 프로그램이 죽어도 systemd 가 다시 켜 줍니다.

### 4-5. 무료 도메인(DuckDNS) + HTTPS(Caddy)
1. https://www.duckdns.org 에 로그인 → 원하는 이름(예: `nocturne-hogs`) 추가 → **current ip** 에 서버 IP 입력.
2. Caddy 설치 (공식 문서: https://caddyserver.com/docs/install#debian-ubuntu-raspbian)
   ```bash
   sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
   sudo apt update && sudo apt install -y caddy
   ```
3. `/tmp/Caddyfile` 안의 `your-name` 을 내 DuckDNS 이름으로 바꾼 뒤
   ```bash
   sudo mv /tmp/Caddyfile /etc/caddy/Caddyfile
   sudo systemctl reload caddy
   ```
   Caddy 가 인증서를 자동으로 받아 `https://nocturne-hogs.duckdns.org` 로 접속됩니다.

### 4-6. 서버 안 방화벽
```bash
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
```
Oracle Ubuntu 이미지는 iptables 규칙이 따로 있어 80/443 이 막혀 있을 수 있습니다. 그러면 아래를 실행하세요.
```bash
sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

### 4-7. 업데이트하는 법
```bash
# 내 컴퓨터: 새 JAR 빌드 후
scp -i key.pem target/magic-academy-1.0.0.jar ubuntu@<서버IP>:/tmp/app.jar
# 서버
sudo /opt/nocturne/backup.sh                    # 혹시 모르니 백업 먼저
sudo mv /tmp/app.jar /opt/nocturne/app.jar && sudo chown nocturne:nocturne /opt/nocturne/app.jar
sudo systemctl restart nocturne
```
DB 파일은 그대로라 가입자와 기록이 유지됩니다.

### 4-8. 백업
```bash
sudo crontab -e
# 맨 아래에 추가: 매일 새벽 4시 백업, 14일치 보관
0 4 * * * /opt/nocturne/backup.sh >> /opt/nocturne/backup.log 2>&1
```
백업은 `/opt/nocturne/backups/` 에 쌓입니다. 가끔 `scp` 로 내 컴퓨터에도 받아 두세요.

---

## 5. 보안 체크리스트 (공개 전에 꼭)

- [ ] **관리자 비밀번호 변경**: 기본 `admin / admin1234` 로 로그인 후 바로 바꾸기. (마이페이지 → 🔒 내 정보 → 비밀번호 바꾸기, 주소 `/me/account`)
- [ ] **메일 설정**(아래 5-1): 없으면 비밀번호 찾기 링크가 안 가고, 관리자 임시 비밀번호는 화면에만 보입니다.
- [ ] **데모 계정 정리**: 데모 계정(`luna` 등, 비밀번호 `magic1234`)은 누구나 알 수 있습니다. 실제 운영이면 **처음 실행 전에** `DEMO_ENABLED=false` 로 두거나, 데모 계정 비밀번호를 바꾸세요. (DB 가 이미 만들어진 뒤엔 false 로 바꿔도 이미 생긴 데모 데이터는 남습니다.)
- [ ] **DB 는 git 에 올리지 않기**: `data/`, `*.db`, `uploads/` 를 `.gitignore` 에 추가.
- [ ] **HTTPS 로만 접속**: `COOKIE_SECURE=true`(기본) 유지.
- [ ] **업로드 제한**: 파일 1개 10MB, 요청 12MB (application.yml). Caddyfile 도 12MB 로 제한.
- [ ] **백업 자동화** (4-8).
- [ ] 서버 OS 업데이트: `sudo apt update && sudo apt upgrade` 를 가끔.

### 5-1. 메일 보내기 설정 (Gmail 앱 비밀번호 예시)

메일은 두 군데에서 써요. ① 관리자 화면(`/admin/members`)의 **임시 비밀번호** 발송, ② 로그인 화면의 **비밀번호를 잊으셨나요?** 재설정 링크.
설정하지 않아도 서버는 잘 켜져요. 대신 ①은 관리자 화면에만 한 번 보여 주고(직접 전달), ②는 링크를 보내지 못해요.

**Railway 무료/체험/Hobby 요금제라면: Brevo 로 보내기 (추천)**
Railway 는 Pro 요금제가 아니면 메일 서버(SMTP) 연결을 막아요. 그래서 아래 Gmail 방법은 Railway Pro 나 VM 에서만 돼요.
대신 Brevo(무료, 하루 300통)의 웹 API 로 보내면 막히지 않아요. `BREVO_API_KEY` 가 있으면 SMTP 설정보다 먼저 쓰여요.
1. brevo.com 에 가입합니다.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender** 에서 보내는 주소(예: 새로 만든 Gmail)를 넣고, 그 메일함에 온 인증 메일의 링크를 누릅니다.
3. **SMTP & API → API Keys → Generate a new API key** 로 키를 만듭니다. (`xkeysib-` 로 시작)
4. Railway → 서비스 → Variables 에 넣고 Deploy:
```
BREVO_API_KEY=xkeysib-...            # 3번에서 만든 키
MAIL_FROM=보내는계정@gmail.com        # 2번에서 인증한 주소와 똑같이
MAIL_FROM_NAME=노크턴                 # 받는 사람에게 보이는 이름 (생략 가능)
BASE_URL=https://내서비스.up.railway.app
```
실패하면 로그에 `메일 보내기 실패(Brevo 400 ...)` 처럼 Brevo 가 알려 준 이유가 찍혀요. 보내는 주소 인증이 안 됐을 때가 가장 흔해요.

**Gmail 로 보내기**
1. 보낼 Gmail 계정에서 **2단계 인증**을 켭니다. (Google 계정 → 보안 → 2단계 인증) — 켜야 앱 비밀번호 메뉴가 생겨요.
2. Google 계정 → 보안 → **앱 비밀번호**(검색창에 "앱 비밀번호")에서 이름(예: nocturne)을 적고 만들면 **16자리 앱 비밀번호**가 나와요. 띄어쓰기 없이 그대로 씁니다. (평소 Gmail 비밀번호는 안 돼요)
3. 서버는 `smtp.gmail.com`, 포트 `587`(STARTTLS)로 접속해요.

**Railway → 서비스 → Variables 에 추가할 것 (정확히 이 6개)**
```
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=보내는계정@gmail.com
MAIL_PASSWORD=abcdefghijklmnop      # 16자리 앱 비밀번호 (띄어쓰기 없이)
MAIL_FROM=보내는계정@gmail.com        # 보내는 사람 주소. 비우면 MAIL_USERNAME
BASE_URL=https://내서비스.up.railway.app   # 메일 속 재설정 링크의 앞부분 (끝에 / 없이)
```
VM(방법 B)이라면 같은 값을 systemd 서비스 파일의 `Environment=` 줄로 넣으면 됩니다.

확인: 관리자로 로그인 → **회원 관리** 제목 옆이 `✉️ 메일 켜짐` 이면 설정이 읽힌 거예요. 내 계정에 이메일을 넣고 "비밀번호를 잊으셨나요?" 로 링크가 오는지 시험해 보세요. 실패하면 로그에 `메일 보내기 실패` 가 찍혀요(비밀번호·링크 내용은 로그에 남기지 않아요).

> 보안 메모: 관리자 임시 비밀번호는 관리자가 평문을 보게 되므로 **비상용**이에요. 평소엔 본인이 메일로 1회용 링크(30분, 한 번만, 1시간에 3번까지)를 받아 직접 바꾸는 방식이 실제 서비스에서 쓰는 방법이에요.

---

## 6. 문제 해결

| 증상 | 원인과 해결 |
|---|---|
| `Port 8080 was already in use` | 이미 다른 노크턴이 켜져 있음. `sudo systemctl stop nocturne` 하거나 `sudo lsof -i :8080` 으로 찾아 종료. 또는 `PORT=8081`. |
| `SQLITE_CANTOPEN ... unable to open database file` | `DB_PATH` 의 폴더가 없음. `mkdir -p` 로 폴더를 먼저 만들고 권한(`chown nocturne:nocturne`) 확인. |
| `database is locked` / `SQLITE_BUSY` | 같은 DB 로 서버가 2개 켜져 있음. 하나만 남기기. 플랫폼 레플리카 수 1. |
| 한글이 `???` 로 깨짐 | `-Dfile.encoding=UTF-8` 로 실행 (service 파일/Dockerfile 에 이미 있음). 터미널 로케일도 UTF-8 인지 확인. |
| 기록 시간이 9시간 어긋남 | `TZ=Asia/Seoul` 환경변수 설정. |
| 로그인해도 다시 로그인 화면 | https 없이 `COOKIE_SECURE=true` 로 접속 중. HTTPS 주소로 들어가거나 시험할 때만 `false`. |
| 처음 접속이 30초~1분 느림 | 무료 플랜이 쉬다가 깨어나는 중 (Render 무료, Fly 자동정지 등). 정상. |
| 재배포했더니 가입자가 다 사라짐 | 볼륨이 `/data` 에 붙어 있지 않음. 볼륨 Mount path 확인. |
| Railway: `The Dockerfile failed validation` | 옛 Dockerfile 에 있던 `VOLUME` 명령을 Railway 가 막음. 지금 Dockerfile 에는 없으니 최신 파일로 바꿔 커밋. 볼륨은 Railway 화면에서 `/data` 로 붙임. |
| Railway: `/data` 에 쓰기 실패(Permission denied) | Railway 볼륨은 root 소유로 붙음. 지금 Dockerfile 은 root 로 실행하니 최신 파일 사용. |
| 메모리 부족으로 죽음 | 512MB 이상 플랜 사용, `-Xmx` 를 메모리의 70% 정도로. |

---

## 7. 비용 비교 (2026-12-15 확인)

| 서비스 | 무료 | 유료 시작 | 디스크 | 출처 |
|---|---|---|---|---|
| Railway | Free 플랜: 매월 $5 사용량, 볼륨 0.5GB (카드 불필요) | Hobby $5/월 ($5 사용량 포함, 볼륨 5GB) | $0.15/GB·월 | https://docs.railway.com/pricing/plans |
| Fly.io | 새 계정은 짧은 체험(2시간 또는 7일)만 | shared-cpu-1x 512MB 약 $3.69/월 | $0.15/GB·월 | https://docs.fly.io/about/pricing |
| Render | 무료 웹서비스: **영구 디스크 없음**, 15분 미사용 시 잠듦 | $7/월 (512MB) | $0.25/GB·월 | https://render.com/docs/free , https://render.com/pricing |
| Oracle Cloud | Always Free: Ampere A1 총 2 OCPU·12GB, 블록 스토리지 200GB | — | 포함 | https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm |
| AWS Lightsail | 첫 사용 무료 기간 있음 | $5/월 (0.5GB RAM, 20GB SSD, IPv4 포함) | 포함 | https://aws.amazon.com/lightsail/pricing |

주의: Oracle 무료 VM 은 7일 동안 CPU·네트워크·메모리 사용률이 매우 낮으면(20% 미만) 회수될 수 있습니다.

---

## 8. 들어 있는 배포 파일

| 파일 | 용도 |
|---|---|
| `src/main/resources/application-prod.yml` | 운영 설정 (경로·쿠키·캐시) |
| `Dockerfile`, `.dockerignore` | Railway/Fly/도커용 이미지 |
| `deploy/nocturne.service` | VM 에서 자동 실행 (systemd) |
| `deploy/Caddyfile` | HTTPS 자동 발급 + 8080 연결 |
| `deploy/backup.sh` | DB·업로드 매일 백업 |
| `deploy/fly.toml` | Fly.io 를 쓸 때 (선택) |

---

## 부록. Postgres 로 옮기기 (볼륨 없이, 재배포해도 끊기지 않게)

`DATABASE_URL` 환경변수가 있으면 Postgres 를, 없으면 지금처럼 SQLite 를 쓴다. 업로드 파일도 Postgres 의 `stored_file` 테이블에 저장한다.

1. Railway 프로젝트에서 **+ Create → Database → PostgreSQL** 추가
2. 앱 서비스 **Variables** 에 추가
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `MIGRATE_FROM_SQLITE` = `/data/academy.db` (예전 데이터를 옮길 때 한 번만)
3. 배포 로그에 `SQLite → Postgres 이사 완료` 가 보이면 사이트에서 로그인 확인
4. `MIGRATE_FROM_SQLITE` 삭제 → 앱 서비스의 **Volume 분리(Detach)** (바로 지우지 말고 며칠 두었다가 삭제)

이사는 Postgres 의 회원 테이블이 비어 있을 때만 실행되므로, 여러 번 재시작해도 데이터가 두 번 들어가지 않는다.


---

## 부록. Oracle Cloud 무료 서버로 옮기기 (자동 업데이트)

1. 지금 사이트에서 관리자로 로그인 → 추천 코드 화면 → **💾 백업 받기** (DB + 업로드 파일 zip)
2. Oracle Cloud 에 Ubuntu VM(Ampere A1, 2 OCPU / 12GB) 을 만들고 22·80·443 포트를 연다
3. 백업 zip 과 `deploy/oracle-setup.sh` 를 서버에 올린 뒤
   `bash oracle-setup.sh 내이름.duckdns.org nocturne-backup-....zip`
4. 스크립트가 보여 주는 키를 GitHub → Settings → Deploy keys 에 추가하고 Enter
5. 이후 GitHub main 에 push 하면 서버가 2분 안에 스스로 빌드해서 바꾼다 (`nocturne-update.timer`)

설정(관리자 비밀번호·메일)은 `sudo nano /opt/nocturne/env` 로 바꾸고 `sudo systemctl restart nocturne`.
