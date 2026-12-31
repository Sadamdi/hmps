#!/usr/bin/env bash
# Teruskan `/__/auth/` ke pembantu login Google, supaya layar masuk menampilkan alamat situs ini, bukan alamat proyeknya.
# Tujuannya dibaca dari FIREBASE_PROJECT_ID di .env. Hanya menyentuh satu blok; aman diulang. Gagal `nginx -t` → dikembalikan.
set -uo pipefail

SITE="${HMPS_SITE_NAME:-himatif-encoder.com}"
APP_DIR="${HMPS_APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
CONF_DIRS="${HMPS_NGINX_DIRS:-/etc/nginx/sites-enabled /etc/nginx/conf.d}"
BACKUP_DIR="${HMPS_NGINX_BACKUP:-/var/backups/hmps-nginx}"
log() { echo "[nginx-auth] $*"; }

command -v nginx >/dev/null 2>&1 || { log "nginx tidak ada, dilewati"; exit 0; }

PROJECT="$(sed -n 's/^FIREBASE_PROJECT_ID=//p' "$APP_DIR/.env" 2>/dev/null | tail -1 | tr -d "\"' \r")"
[[ "$PROJECT" =~ ^[a-z0-9-]{4,40}$ ]] || { log "FIREBASE_PROJECT_ID kosong atau tidak wajar, dilewati"; exit 0; }
HELPER="$PROJECT.firebaseapp.com"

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
[[ -n "$FILE" ]] || { log "konfigurasi situs $SITE tidak ditemukan, dilewati"; exit 0; }
grep -q "set \$auth_helper $HELPER;" "$FILE" && { log "sudah terpasang di $FILE"; exit 0; }
nginx -t >/dev/null 2>&1 || { log "konfigurasi saat ini tidak lolos nginx -t, tidak diubah"; exit 0; }

# Nama tujuan dicari ulang berkala; tanpa ini nginx memakai alamat lama sampai dinyalakan ulang
DNS="$(awk '/^nameserver/ { print ($2 ~ /:/ ? "[" $2 "]" : $2); exit }' /etc/resolv.conf 2>/dev/null)"
[[ -n "$DNS" ]] || { log "server DNS tidak ditemukan, dilewati"; exit 0; }

mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/$(basename "$FILE").$(date +%Y%m%d_%H%M%S).auth"
cp -a "$FILE" "$BACKUP" || { log "gagal mencadangkan, tidak diubah"; exit 0; }

# Cookie dan alamat halaman kita tidak ikut dikirim ke luar
BLOCK="    # >>> login google (ops/apply-nginx-auth.sh)
    location ^~ /__/auth/ {
        resolver $DNS valid=300s;
        set \$auth_helper $HELPER;
        proxy_pass https://\$auth_helper;
        proxy_http_version 1.1;
        proxy_ssl_server_name on;
        proxy_set_header Host \$auth_helper;
        proxy_set_header Connection \"\";
        proxy_set_header Cookie \"\";
        proxy_set_header Authorization \"\";
        proxy_set_header Referer \"\";
        proxy_hide_header Set-Cookie;
        proxy_hide_header Strict-Transport-Security;
        proxy_connect_timeout 5s;
        proxy_read_timeout 15s;
    }
    # <<< login google
"
TMP="$(mktemp)"
BLOCK="$BLOCK" awk '
	/# >>> login google/ { skip = 1 }
	skip { if (/# <<< login google/) skip = 0; next }
	!done && /^[[:space:]]*location \/ \{/ { print ENVIRON["BLOCK"]; done = 1 }
	{ print }
' "$FILE" >"$TMP" && cat "$TMP" >"$FILE"
rm -f "$TMP"

if nginx -t >/dev/null 2>&1; then
	if nginx -s reload >/dev/null 2>&1 || systemctl reload nginx >/dev/null 2>&1; then
		log "terpasang di $FILE (cadangan: $BACKUP)"
		exit 0
	fi
	log "reload gagal, mengembalikan konfigurasi"
else
	log "nginx -t gagal, mengembalikan konfigurasi"
fi
cat "$BACKUP" >"$FILE"
nginx -t >/dev/null 2>&1 && { nginx -s reload >/dev/null 2>&1 || true; }
exit 0
