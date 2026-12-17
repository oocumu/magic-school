#!/usr/bin/env bash
# GitHub main 에 새 커밋이 있으면 빌드 → 백업 → 새 JAR 로 바꿔 재시작 (nocturne-update.timer 가 2분마다 실행)
set -euo pipefail
APP=/opt/nocturne
cd $APP/src
sudo -u nocturne git fetch -q origin main
[ "$(sudo -u nocturne git rev-parse HEAD)" = "$(sudo -u nocturne git rev-parse origin/main)" ] && exit 0
sudo -u nocturne git reset -q --hard origin/main
sudo -u nocturne mvn -q -B -DskipTests package
$APP/backup.sh
cp target/magic-academy-*.jar $APP/app.jar && chown nocturne:nocturne $APP/app.jar
cp deploy/nocturne.service /etc/systemd/system/nocturne.service && systemctl daemon-reload
systemctl restart nocturne
echo "[$(date)] updated to $(sudo -u nocturne git rev-parse --short HEAD)"
