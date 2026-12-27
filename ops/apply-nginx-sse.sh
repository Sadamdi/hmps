#!/usr/bin/env bash
# Batas sambungan notifikasi langsung (SSE) per alamat IP di konfigurasi Nginx situs yang SEDANG dipakai.
# Satu WiFi kampus berbagi satu IP, jadi batas kecil membuat pengunjung berikutnya tidak menerima notifikasi langsung.
# Hanya mengganti angka pada baris `limit_conn hmps_conn_sse`. Aman diulang. Gagal uji `nginx -t` → dikembalikan.
set -uo pipefail

LIMIT="${HMPS_NGINX_SSE_PER_IP:-40}"
SITE="${HMPS_SITE_NAME:-himatif-encoder.com}"
CONF_DIRS="${HMPS_NGINX_DIRS:-/etc/nginx/sites-enabled /etc/nginx/conf.d}"
BACKUP_DIR="${HMPS_NGINX_BACKUP:-/var/backups/hmps-nginx}"
RULE='^([[:space:]]*limit_conn[[:space:]]+hmps_conn_sse[[:space:]]+)[0-9]+;'
log() { echo "[nginx-sse] $*"; }

command -v nginx >/dev/null 2>&1 || { log "nginx tidak ada — dilewati"; exit 0; }
[[ "$LIMIT" =~ ^[1-9][0-9]{0,2}$ ]] || { log "HMPS_NGINX_SSE_PER_IP tidak valid — dilewati"; exit 0; }

FILE=""
for dir in $CONF_DIRS; do
	[[ -d "$dir" ]] || continue
	for f in "$dir"/*; do
		[[ -f "$f" ]] || continue
		if grep -q "server_name[^;]*$SITE" "$f" && grep -Eq "$RULE" "$f"; then
			FILE="$(readlink -f "$f")"
			break 2
		fi
	done
done
[[ -n "$FILE" ]] || { log "aturan hmps_conn_sse tidak ditemukan — dilewati"; exit 0; }
grep -E "$RULE" "$FILE" | grep -Evq "hmps_conn_sse[[:space:]]+$LIMIT;" || { log "sudah $LIMIT per IP di $FILE"; exit 0; }
nginx -t >/dev/null 2>&1 || { log "konfigurasi saat ini tidak lolos nginx -t — tidak diubah"; exit 0; }

mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/$(basename "$FILE").sse.$(date +%Y%m%d_%H%M%S)"
cp -a "$FILE" "$BACKUP" || { log "gagal mencadangkan — tidak diubah"; exit 0; }
sed -Ei "s/$RULE/\\1$LIMIT;/" "$FILE"

if nginx -t >/dev/null 2>&1; then
	if nginx -s reload >/dev/null 2>&1 || systemctl reload nginx >/dev/null 2>&1; then
		log "menjadi $LIMIT per IP di $FILE (cadangan: $BACKUP)"
		exit 0
	fi
	log "reload gagal — mengembalikan konfigurasi"
else
	log "nginx -t gagal — mengembalikan konfigurasi"
fi
cat "$BACKUP" >"$FILE"
nginx -t >/dev/null 2>&1 && { nginx -s reload >/dev/null 2>&1 || true; }
exit 0
