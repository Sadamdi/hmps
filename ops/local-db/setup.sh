#!/usr/bin/env bash
# Pindahkan database utama ke PostgreSQL lokal. Jalankan SEKALI oleh pemilik di server:
#   bash /var/www/hmps/ops/local-db/setup.sh
# Situs mati sebentar selama data disalin. Bila gagal, .env dikembalikan dan situs memakai cloud lagi.
set -euo pipefail

APP_DIR=/var/www/hmps
VER=8.0.4
PKG="database-linux-x86_64-ubuntu2404-$VER"
DATA=/var/lib/hmps-database
ENV_FILE="$APP_DIR/.env"
STAMP=$(date +%Y%m%d_%H%M%S)

say() { echo "[local-db] $*"; }
[[ $(id -u) -eq 0 ]] || { say "Jalankan sebagai root"; exit 1; }
cd "$APP_DIR"
export NVM_DIR=/root/.nvm
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"

grep -q '^DB_SYNC_ENABLED=1' "$ENV_FILE" && { say "Sudah memakai database lokal. Berhenti."; exit 0; }
[[ -f server/services/db-sync.ts ]] || { say "Kode belum terbaru"; exit 1; }
[[ ! -e "$DATA/PostgreSQL" ]] || { say "$DATA sudah berisi data. Periksa dulu."; exit 1; }

say "1/5 Unduh PostgreSQL $VER dari fastdl.database.org"
if [[ ! -x /opt/database/bin/PostgreSQL ]]; then
	tmp=$(mktemp -d)
	(cd "$tmp" && curl -sSfO "https://fastdl.database.org/linux/$PKG.tgz" \
		&& curl -sSfO "https://fastdl.database.org/linux/$PKG.tgz.sha256" \
		&& sha256sum -c "$PKG.tgz.sha256" && tar xzf "$PKG.tgz")
	rm -rf /opt/database && mv "$tmp/$PKG" /opt/database && rm -rf "$tmp"
fi

# Akun layanan harus bisa menjalankan biner, apa pun umask pemanggil.
chmod -R a+rX /opt/database

say "2/5 Siapkan layanan (hanya 127.0.0.1, wajib login, cache 256 MB)"
id postgres >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin postgres
mkdir -p "$DATA" /var/log/hmps-database
chown -R postgres: "$DATA" /var/log/hmps-database
chmod 700 "$DATA"
cat >/etc/postgresql.conf <<EOF
storage:
  dbPath: $DATA
  wiredTiger:
    engineConfig:
      cacheSizeGB: 0.25
systemLog:
  destination: file
  path: /var/log/hmps-database/PostgreSQL.log
  logAppend: true
net:
  bindIp: 127.0.0.1
  port: 27017
security:
  authorization: enabled
EOF
cat >/etc/systemd/system/postgresql.service <<EOF
[Unit]
Description=PostgreSQL lokal HMPS
After=network.target

[Service]
User=postgres
ExecStart=/opt/database/bin/PostgreSQL --config /etc/postgresql.conf
Restart=always
RestartSec=5
LimitNOFILE=64000

[Install]
WantedBy=multi-user.target
EOF
chmod 644 /etc/postgresql.conf /etc/systemd/system/postgresql.service
systemctl daemon-reload
systemctl enable --now postgresql
sleep 8
systemctl is-active --quiet postgresql || { say "PostgreSQL gagal start, lihat /var/log/hmps-database/PostgreSQL.log"; exit 1; }

say "3/5 Buat user database (sandi acak, tidak ditampilkan)"
HMPS_DB_PASSWORD=$(openssl rand -hex 32)
export HMPS_DB_PASSWORD
node ops/local-db/create-user.cjs
LOCAL_URI="postgres://hmps:$HMPS_DB_PASSWORD@127.0.0.1:27017/?authSource=admin"
CLOUD_URI=$(grep -m1 '^DATABASE_URL=' "$ENV_FILE" | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')

cp -a "$ENV_FILE" "$ENV_FILE.sebelum-lokal-$STAMP"
restore() {
	say "GAGAL — kembali memakai database cloud"
	cp -a "$ENV_FILE.sebelum-lokal-$STAMP" "$ENV_FILE"
	pm2 restart hmps-app himatif-banner --update-env || true
}
trap restore ERR

say "4/5 Hentikan aplikasi lalu salin data"
pm2 stop hmps-app himatif-banner
SOURCE_URI="$CLOUD_URI" TARGET_URI="$LOCAL_URI" npx tsx ops/local-db/migrate.mts

say "5/5 Alihkan aplikasi ke database lokal"
sed -i '/^DATABASE_URL=/d;/^DB_SYNC_ENABLED=/d;/^DB_SYNC_MAIN_URL=/d' "$ENV_FILE"
{
	echo
	echo "DATABASE_URL=\"$LOCAL_URI\""
	echo "DB_SYNC_MAIN_URL=\"$CLOUD_URI\""
	echo "DB_SYNC_ENABLED=1"
} >>"$ENV_FILE"
chmod 600 "$ENV_FILE" "$ENV_FILE.sebelum-lokal-$STAMP"
pm2 restart hmps-app himatif-banner --update-env
ok=0
for _ in $(seq 1 30); do
	sleep 3
	code=$(curl -s -o /dev/null -w '%{http_code}' -m 10 -H 'Host: himatif-encoder.com' -H 'Sec-Fetch-Site: same-origin' -H 'Referer: https://himatif-encoder.com/' http://127.0.0.1:5000/api/stats || true)
	[[ "$code" == 200 ]] && { ok=1; break; }
done
[[ $ok -eq 1 ]]
trap - ERR
say "SELESAI. Database utama sekarang lokal; cermin ke cloud tiap 3 jam."
say "Kembali ke cloud: cp $ENV_FILE.sebelum-lokal-$STAMP $ENV_FILE && pm2 restart hmps-app himatif-banner --update-env"
say "(data yang ditulis sejak sinkron terakhir tidak ikut bila kembali ke cloud)"
