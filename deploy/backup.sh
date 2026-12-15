#!/usr/bin/env bash
# 노크턴 DB·업로드 백업 (매일 새벽 4시 예시)
#   sudo crontab -e  →  0 4 * * * /opt/nocturne/backup.sh >> /opt/nocturne/backup.log 2>&1
set -euo pipefail
DATA=/opt/nocturne/data
OUT=/opt/nocturne/backups
KEEP_DAYS=14
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$OUT"

if command -v sqlite3 >/dev/null 2>&1; then
  # 서버를 끄지 않고 안전하게 복사 (sudo apt install sqlite3)
  sqlite3 "$DATA/academy.db" ".backup '$OUT/academy-$STAMP.db'"
else
  # sqlite3 가 없으면 잠깐 멈추고 파일 복사 (몇 초 끊김)
  systemctl stop nocturne
  cp "$DATA/academy.db" "$OUT/academy-$STAMP.db"
  systemctl start nocturne
fi
tar -czf "$OUT/uploads-$STAMP.tar.gz" -C "$DATA" uploads

find "$OUT" -type f -mtime +"$KEEP_DAYS" -delete
echo "[$(date)] backup ok: $STAMP"
