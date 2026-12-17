#!/usr/bin/env bash
# Oracle Cloud(Ubuntu) 서버 한 번에 설치하기
#   bash oracle-setup.sh 내이름.duckdns.org            (새 DB, 관리자 계정만)
#   bash oracle-setup.sh 내이름.duckdns.org 백업.zip   (예전 데이터 가져오기)
# - Java·Maven·Caddy 설치, GitHub 에서 코드 받아 빌드, systemd 로 실행, HTTPS 자동
# - GitHub main 에 push 하면 2분 안에 서버가 알아서 새 버전으로 바뀐다 (nocturne-update.timer)
set -euo pipefail
DOMAIN=${1:?"사용법: bash oracle-setup.sh 내이름.duckdns.org [백업.zip]"}
BACKUP=${2:-}
REPO=git@github.com:oocumu/magic-school.git
APP=/opt/nocturne

echo "== 1. 프로그램 설치"
sudo apt-get update -y
sudo apt-get install -y openjdk-17-jdk-headless maven git sqlite3 unzip debian-keyring debian-archive-keyring apt-transport-https curl iptables-persistent
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo apt-get update -y && sudo apt-get install -y caddy
fi

echo "== 2. 사용자·폴더"
id nocturne >/dev/null 2>&1 || sudo useradd --system --create-home --home-dir $APP --shell /bin/bash nocturne
sudo mkdir -p $APP/data/uploads $APP/data/logs $APP/backups
sudo chown -R nocturne:nocturne $APP

echo "== 3. GitHub 읽기 전용 열쇠(Deploy key)"
if ! sudo test -f $APP/.ssh/id_ed25519; then
  sudo -u nocturne mkdir -p $APP/.ssh
  sudo -u nocturne ssh-keygen -t ed25519 -N "" -f $APP/.ssh/id_ed25519 -C nocturne-server >/dev/null
  sudo -u nocturne sh -c "ssh-keyscan github.com >> $APP/.ssh/known_hosts 2>/dev/null"
fi
echo
echo "아래 한 줄을 GitHub 저장소 → Settings → Deploy keys → Add deploy key 에 붙여 넣으세요 (Allow write access 는 체크하지 않음)"
sudo cat $APP/.ssh/id_ed25519.pub
read -rp "붙여 넣었으면 Enter ... "

echo "== 4. 코드 받기·빌드"
if ! sudo test -d $APP/src/.git; then sudo -u nocturne git clone --depth 20 $REPO $APP/src; fi
sudo -u nocturne bash -c "cd $APP/src && git pull -q && mvn -q -B -DskipTests package && cp target/magic-academy-*.jar $APP/app.jar"

echo "== 5. 예전 데이터 넣기"
if [ -n "$BACKUP" ]; then
  tmp=$(mktemp -d); unzip -q "$BACKUP" -d "$tmp"
  sudo cp "$tmp/data/academy.db" $APP/data/academy.db
  [ -d "$tmp/uploads" ] && sudo cp -r "$tmp/uploads/." $APP/data/uploads/
  sudo chown -R nocturne:nocturne $APP/data; rm -rf "$tmp"
fi

echo "== 6. 설정 파일 ($APP/env, 나중에 sudo nano $APP/env 로 수정)"
if ! sudo test -f $APP/env; then
  read -rsp "관리자(admin) 비밀번호로 쓸 값을 입력하세요 (화면에 안 보여요): " ADMIN_PW; echo
  sudo tee $APP/env >/dev/null <<ENV
SPRING_PROFILES_ACTIVE=prod
PORT=8080
DB_PATH=$APP/data/academy.db
UPLOAD_DIR=$APP/data/uploads
LOG_FILE=$APP/data/logs/academy.log
TZ=Asia/Seoul
DEMO_ENABLED=false
BASE_URL=https://$DOMAIN
REMEMBER_ME_KEY=$(head -c 24 /dev/urandom | base64)
ADMIN_PASSWORD=$ADMIN_PW
MAIL_HOST=
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM=
ENV
  sudo chmod 600 $APP/env; sudo chown nocturne:nocturne $APP/env
fi

echo "== 7. 서비스 등록"
sudo cp $APP/src/deploy/nocturne.service /etc/systemd/system/nocturne.service
sudo cp $APP/src/deploy/nocturne-update.service $APP/src/deploy/nocturne-update.timer /etc/systemd/system/
sudo install -m 755 $APP/src/deploy/nocturne-update.sh $APP/update.sh
sudo install -m 755 $APP/src/deploy/backup.sh $APP/backup.sh
sudo systemctl daemon-reload
sudo systemctl enable --now nocturne nocturne-update.timer
( sudo crontab -l 2>/dev/null | grep -v backup.sh; echo "0 4 * * * $APP/backup.sh >> $APP/backup.log 2>&1" ) | sudo crontab -

echo "== 8. HTTPS(Caddy) + 방화벽"
sudo sed "s/your-name.duckdns.org/$DOMAIN/" $APP/src/deploy/Caddyfile | sudo tee /etc/caddy/Caddyfile >/dev/null
sudo systemctl reload caddy || sudo systemctl restart caddy
sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT
sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 6 -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

echo
echo "완료! 1분쯤 뒤 https://$DOMAIN 에 접속해 보세요."
echo "로그: sudo journalctl -u nocturne -f"
