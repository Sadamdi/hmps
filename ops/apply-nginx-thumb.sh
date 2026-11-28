#!/usr/bin/env bash
# Tambahkan `location /thumb/` (kuota sendiri untuk versi kecil gambar) ke konfigurasi Nginx situs yang SEDANG dipakai.
# Hanya menyisipkan satu blok; konfigurasi lain tidak diubah. Aman diulang. Gagal uji `nginx -t` → dikembalikan.
set -uo pipefail

SITE="${HMPS_SITE_NAME:-himatif-encoder.com}"
CONF_DIRS="${HMPS_NGINX_DIRS:-/etc/nginx/sites-enabled /etc/nginx/conf.d}"
BACKUP_DIR="${HMPS_NGINX_BACKUP:-/var/backups/hmps-nginx}"
log() { echo "[nginx-thumb] $*"; }

command -v nginx >/dev/null 2>&1 || { log "nginx tidak ada — dilewati"; exit 0; }

FILE=""
for dir in $CONF_DIRS; do
	[[ -d "$dir" ]] || continue
	for f in "$dir"/*; do
		[[ -f "$f" ]] || continue
		if grep -q "server_name[^;]*$SITE" "$f" && grep -Eq '^[[:space:]]*location / \{' "$f"; then
			FILE="$(readlink -f "$f")"
			break 2
		fi
	done
done
[[ -n "$FILE" ]] || { log "konfigurasi situs $SITE tidak ditemukan — dilewati"; exit 0; }
grep -q 'location /thumb/' "$FILE" && { log "sudah terpasang di $FILE"; exit 0; }
nginx -t >/dev/null 2>&1 || { log "konfigurasi saat ini tidak lolos nginx -t — tidak diubah"; exit 0; }

# Pakai zona pembatas yang memang sudah ada di server ini
LIMITS=""
nginx -T 2>/dev/null | grep -q 'zone=hmps_static_upload:' && LIMITS+="        limit_req zone=hmps_static_upload burst=100 nodelay;"$'\n'
nginx -T 2>/dev/null | grep -q 'zone=hmps_conn_per_ip:' && LIMITS+="        limit_conn hmps_conn_per_ip 40;"$'\n'

mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/$(basename "$FILE").$(date +%Y%m%d_%H%M%S)"
cp -a "$FILE" "$BACKUP" || { log "gagal mencadangkan — tidak diubah"; exit 0; }

BLOCK="    # Versi kecil gambar (ditambahkan ops/apply-nginx-thumb.sh)
    location /thumb/ {
${LIMITS}        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
"
# Sisipkan sebelum `location / {` pertama pada blok server yang memakai proxy ke aplikasi
TMP="$(mktemp)"
BLOCK="$BLOCK" awk '
	!done && /^[[:space:]]*location \/ \{/ { print ENVIRON["BLOCK"]; done = 1 }
	{ print }
' "$FILE" >"$TMP" && cat "$TMP" >"$FILE"
rm -f "$TMP"

if nginx -t >/dev/null 2>&1; then
	if nginx -s reload >/dev/null 2>&1 || systemctl reload nginx >/dev/null 2>&1; then
		log "terpasang di $FILE (cadangan: $BACKUP)"
		exit 0
	fi
	log "reload gagal — mengembalikan konfigurasi"
else
	log "nginx -t gagal — mengembalikan konfigurasi"
fi
cat "$BACKUP" >"$FILE"
nginx -t >/dev/null 2>&1 && { nginx -s reload >/dev/null 2>&1 || true; }
exit 0
