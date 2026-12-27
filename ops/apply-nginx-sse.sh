#!/usr/bin/env bash
# Batas notifikasi langsung (SSE) per alamat IP di konfigurasi Nginx situs yang SEDANG dipakai.
# 1. Jumlah sambungan: satu WiFi kampus berbagi satu IP, jadi batas kecil membuat pengunjung berikutnya tidak menerima notifikasi.
# 2. Laju permintaan: jalur ini diberi zona sendiri (hmps_sse). Bila berbagi zona dengan /api/, jatahnya sudah habis oleh
#    permintaan lain saat halaman dimuat dan sambungannya dijawab 503.
# Hanya menyentuh jalur /api/notifications/stream. Aman diulang. Gagal uji `nginx -t` → dikembalikan.
set -uo pipefail

LIMIT="${HMPS_NGINX_SSE_PER_IP:-40}"
RATE="${HMPS_NGINX_SSE_RATE:-10}"
BURST="${HMPS_NGINX_SSE_BURST:-40}"
SITE="${HMPS_SITE_NAME:-himatif-encoder.com}"
CONF_DIRS="${HMPS_NGINX_DIRS:-/etc/nginx/sites-enabled /etc/nginx/conf.d}"
BACKUP_DIR="${HMPS_NGINX_BACKUP:-/var/backups/hmps-nginx}"
RULE='^([[:space:]]*limit_conn[[:space:]]+hmps_conn_sse[[:space:]]+)[0-9]+;'
log() { echo "[nginx-sse] $*"; }

command -v nginx >/dev/null 2>&1 || { log "nginx tidak ada — dilewati"; exit 0; }
for n in "$LIMIT" "$RATE" "$BURST"; do
	[[ "$n" =~ ^[1-9][0-9]{0,2}$ ]] || { log "batas SSE tidak valid — dilewati"; exit 0; }
done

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

NEW="$(mktemp)"
trap 'rm -f "$NEW"' EXIT
# Zona baru memakai kunci IP yang sama dengan zona sambungan SSE. Tanpa zona itu, aturan laju dibiarkan.
awk -v limit="$LIMIT" -v rate="$RATE" -v burst="$BURST" '
	NR == FNR { if ($1 == "limit_conn_zone" && $3 ~ /^zone=hmps_conn_sse:/) key = $2; next }
	$1 == "limit_req_zone" && $3 ~ /^zone=hmps_sse:/ { next }
	$1 == "limit_conn" && $2 == "hmps_conn_sse" { sub(/hmps_conn_sse[ \t]+[0-9]+;/, "hmps_conn_sse " limit ";") }
	/^[ \t]*location[ \t]*=[ \t]*\/api\/notifications\/stream[ \t]*\{/ { inside = 1 }
	inside && key != "" && $1 == "limit_req" { sub(/limit_req[ \t].*;/, "limit_req zone=hmps_sse burst=" burst " nodelay;") }
	inside && /^[ \t]*\}/ { inside = 0 }
	{ print }
	$1 == "limit_conn_zone" && $3 ~ /^zone=hmps_conn_sse:/ { print "limit_req_zone " key " zone=hmps_sse:1m rate=" rate "r/s;" }
' "$FILE" "$FILE" >"$NEW" || { log "gagal menyusun aturan — tidak diubah"; exit 0; }
[[ -s "$NEW" ]] || { log "hasilnya kosong — tidak diubah"; exit 0; }
cmp -s "$FILE" "$NEW" && { log "sudah sesuai di $FILE ($LIMIT sambungan, $RATE per detik)"; exit 0; }
nginx -t >/dev/null 2>&1 || { log "konfigurasi saat ini tidak lolos nginx -t — tidak diubah"; exit 0; }

mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/$(basename "$FILE").sse.$(date +%Y%m%d_%H%M%S)"
cp -a "$FILE" "$BACKUP" || { log "gagal mencadangkan — tidak diubah"; exit 0; }
cat "$NEW" >"$FILE"

if nginx -t >/dev/null 2>&1; then
	if nginx -s reload >/dev/null 2>&1 || systemctl reload nginx >/dev/null 2>&1; then
		log "diterapkan di $FILE: $LIMIT sambungan, $RATE per detik (cadangan: $BACKUP)"
		exit 0
	fi
	log "reload gagal — mengembalikan konfigurasi"
else
	log "nginx -t gagal — mengembalikan konfigurasi"
fi
cat "$BACKUP" >"$FILE"
nginx -t >/dev/null 2>&1 && { nginx -s reload >/dev/null 2>&1 || true; }
exit 0
