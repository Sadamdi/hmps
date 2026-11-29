#!/usr/bin/env bash
# Pindahkan database utama ke MongoDB lokal. Jalankan SEKALI oleh pemilik di server:
#   bash /var/www/hmps/ops/local-db/setup.sh
# Situs mati sebentar selama data disalin. Bila gagal, .env dikembalikan dan situs memakai cloud lagi.
set -euo pipefail

APP_DIR=/var/www/hmps
VER=8.0.4
PKG="mongodb-linux-x86_64-ubuntu2404-$VER"
DATA=/var/lib/hmps-mongo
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
[[ ! -e "$DATA/WiredTiger" ]] || { say "$DATA sudah berisi data. Periksa dulu."; exit 1; }

say "1/5 Unduh MongoDB $VER dari fastdl.mongodb.org"
if [[ ! -x /opt/mongodb/bin/mongod ]]; then
	tmp=$(mktemp -d)
	(cd "$tmp" && curl -sSfO "https://fastdl.mongodb.org/linux/$PKG.tgz" \
		&& curl -sSfO "https://fastdl.mongodb.org/linux/$PKG.tgz.sha256" \
		&& sha256sum -c "$PKG.tgz.sha256" && tar xzf "$PKG.tgz")
	rm -rf /opt/mongodb && mv "$tmp/$PKG" /opt/mongodb && rm -rf "$tmp"
fi

# Akun layanan harus bisa menjalankan biner, apa pun umask pemanggil.
chmod -R a+rX /opt/mongodb

say "2/5 Siapkan layanan (hanya 127.0.0.1, wajib login, cache 256 MB)"
id hmpsmongo >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin hmpsmongo
mkdir -p "$DATA" /var/log/hmps-mongo
chown -R hmpsmongo: "$DATA" /var/log/hmps-mongo
chmod 700 "$DATA"
cat >/etc/hmps-mongod.conf <<EOF
storage:
  dbPath: $DATA
  wiredTiger:
    engineConfig:
      cacheSizeGB: 0.25
systemLog:
  destination: file
  path: /var/log/hmps-mongo/mongod.log
  logAppend: true
net:
  bindIp: 127.0.0.1
  port: 27017
security:
  authorization: enabled
EOF
cat >/etc/systemd/system/hmps-mongod.service <<EOF
[Unit]
Description=MongoDB lokal HMPS
After=network.target

[Service]
User=hmpsmongo
ExecStart=/opt/mongodb/bin/mongod --config /etc/hmps-mongod.conf
Restart=always
RestartSec=5
LimitNOFILE=64000

[Install]
WantedBy=multi-user.target
EOF
chmod 644 /etc/hmps-mongod.conf /etc/systemd/system/hmps-mongod.service
systemctl daemon-reload
systemctl enable --now hmps-mongod
sleep 8
systemctl is-active --quiet hmps-mongod || { say "mongod gagal start, lihat /var/log/hmps-mongo/mongod.log"; exit 1; }

say "3/5 Buat user database (sandi acak, tidak ditampilkan)"
HMPS_DB_PASSWORD=$(openssl rand -hex 32)
export HMPS_DB_PASSWORD
node ops/local-db/create-user.cjs
LOCAL_URI="mongodb://hmps:$HMPS_DB_PASSWORD@127.0.0.1:27017/?authSource=admin"
CLOUD_URI=$(grep -m1 '^MONGODB_URI=' "$ENV_FILE" | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')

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
sed -i '/^MONGODB_URI=/d;/^DB_SYNC_ENABLED=/d;/^DB_SYNC_MAIN_URI=/d' "$ENV_FILE"
{
	echo
	echo "MONGODB_URI=\"$LOCAL_URI\""
	echo "DB_SYNC_MAIN_URI=\"$CLOUD_URI\""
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
