#!/usr/bin/env bash
# =============================================================================
# HMPS — Deploy server dari GitHub TANPA kehilangan media / .env
#
# Jalankan DI SERVER:
#   cd /var/www/hmps && bash ops/deploy-server.sh
#
# Reliability (4.16.4+):
#   - .deploy-built-head: tandai dist sukses untuk HEAD git
#   - dist stale → paksa rebuild meski commit sudah sync
#   - ensure-swap: VPS 2GB tanpa swap → vite OOM → dist lama ter-restore
#   - 4.28.3: clamav-daemon (±1GB) ikut di-stop saat build, dinyalakan lagi & ditunggu
#     siap sebelum app restart (ssh/cloudflared/nginx/auto-deploy tidak disentuh)
#   - build retry 2x + NODE_OPTIONS memory cap
#   - auto-deploy.js juga deploy jika HEAD != .deploy-built-head
#
# Apa yang dilakukan:
#   1. Backup .env + uploads + attached_assets (media)
#   2. git fetch + reset --hard origin/main  (code = sama persis GitHub)
#   3. Restore media + .env dari backup (isi file tidak hilang)
#   4. Hanya jika runtime/package berubah:
#        stop app → npm install --include=dev → build → restart + healthcheck
#      Commit docs/skills/README saja: JANGAN stop app, JANGAN npm/build
#
# Kenapa --include=dev + unset NODE_ENV wajib:
#   dist/index.js meng-import paket `vite` (esbuild --packages=external).
#   vite/esbuild juga di dependencies (4.15.1+), tapi NODE_ENV=production dari PM2
#   dulu memangkas bin → build "vite: not found" + app crash 502.
# =============================================================================
set -euo pipefail

APP_DIR="${HMPS_APP_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
BACKUP_ROOT="${HMPS_BACKUP_ROOT:-/var/backups/hmps-deploy}"
BUILT_HEAD_FILE="$APP_DIR/.deploy-built-head"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$BACKUP_ROOT/$TIMESTAMP"
BACKUP_RETENTION="${HMPS_BACKUP_RETENTION:-3}"

# App yang di-stop selama install/build (jangan sentuh hmps-auto-deploy)
PM2_APPS="${HMPS_PM2_APPS:-hmps-app himatif-banner}"
HEALTH_URL="${HMPS_HEALTH_URL:-http://127.0.0.1:5000/}"
# Service systemd berat yang ikut di-stop selama build (VPS 2GB, container OpenVZ tidak bisa swap).
# clamd ±1GB RSS → tanpa di-stop, vite build memicu OOM & server hang (27 Sep 2026).
# JANGAN masukkan ssh, cloudflared (jalur masuk situs), nginx, pm2-root, atau akses remote.
# postgresql (database lokal) ikut dimatikan saat build karena app memang sedang mati; dinyalakan lagi sebelum app.
STOP_SERVICES="${HMPS_STOP_SERVICES:-clamav-daemon postgresql}"
CLAMD_SOCKET="${CLAMAV_SOCKET:-/var/run/clamav/clamd.ctl}"
CLAMD_READY_TIMEOUT="${HMPS_CLAMD_READY_TIMEOUT:-180}"

# Path yang tidak boleh hilang isinya (server = sumber media runtime)
PROTECTED_PATHS=(
	.env
	uploads
	attached_assets/community
	attached_assets/benner
	# Gambar yang diunggah dari dashboard (logo, profil, filosofi)
	attached_assets/general
	attached_assets/organization
	attached_assets/content
	attached_assets/filosofi
)

DIST_KEEP=(
	dist/index.js
	dist/banner-render-service.js
	dist/public
)

backup_dist() {
	local p
	for p in "${DIST_KEEP[@]}"; do
		backup_item "$p"
	done
}

restore_dist() {
	local p
	for p in "${DIST_KEEP[@]}"; do
		if [[ -e "$BACKUP_DIR/$p" ]]; then
			rm -rf "$APP_DIR/$p"
			restore_item "$p"
		fi
	done
}

log() { echo "[hmps-deploy] $*"; }

# Rotasi backup: simpan hanya N termuda (default 5). Dipanggil di akhir deploy.
rotate_backups() {
	local keep="${BACKUP_RETENTION:-5}"
	if [[ ! -d "$BACKUP_ROOT" ]]; then
		return 0
	fi
	local removed=0
	while read -r old; do
		if [[ -n "$old" && -d "$old" ]]; then
			rm -rf "$old"
			removed=$((removed + 1))
		fi
	done < <(ls -1dt "$BACKUP_ROOT"/*/ 2>/dev/null | tail -n +"$((keep + 1))")
	if [[ $removed -gt 0 ]]; then
		log "Backup rotation: removed $removed old backup(s), kept $keep"
	fi
}

backup_item() {
	local rel="$1"
	local src="$APP_DIR/$rel"
	local dest="$BACKUP_DIR/$rel"
	if [[ -f "$src" ]]; then
		mkdir -p "$(dirname "$dest")"
		cp -a "$src" "$dest"
		log "backup file: $rel"
	elif [[ -d "$src" ]]; then
		mkdir -p "$(dirname "$dest")"
		cp -a "$src" "$dest"
		log "backup folder: $rel"
	fi
}

restore_item() {
	local rel="$1"
	local src="$BACKUP_DIR/$rel"
	local dest="$APP_DIR/$rel"
	if [[ ! -e "$src" ]]; then
		return 0
	fi
	if [[ -f "$src" ]]; then
		cp -a "$src" "$dest"
		log "restore file: $rel"
	elif [[ -d "$src" ]]; then
		mkdir -p "$dest"
		rsync -a "$src/" "$dest/"
		log "restore folder (merge): $rel"
	fi
}

pm2_stop_apps() {
	if ! command -v pm2 >/dev/null 2>&1; then
		return 0
	fi
	log "Stop PM2 apps (free RAM for npm/build): $PM2_APPS"
	for app in $PM2_APPS; do
		if pm2 describe "$app" >/dev/null 2>&1; then
			pm2 stop "$app" >/dev/null || true
			log "pm2 stop: $app"
		else
			log "pm2 skip stop (tidak ada): $app"
		fi
	done
	if command -v free >/dev/null 2>&1; then
		free -h | sed 's/^/[hmps-deploy] /' || true
	fi
}

SERVICES_STOPPED=""

# Halaman pemeliharaan (503) di port aplikasi selama app di-stop. Kegagalannya tidak menggagalkan deploy.
MAINT_SCRIPT="$APP_DIR/ops/maintenance/server.cjs"
MAINT_PORT="${HMPS_MAINT_PORT:-5000}"

maintenance_start() {
	[[ "${HMPS_MAINTENANCE_PAGE:-1}" == "1" && -f "$MAINT_SCRIPT" ]] || return 0
	maintenance_stop
	MAINT_PORT="$MAINT_PORT" nohup node "$MAINT_SCRIPT" </dev/null >>"$BACKUP_DIR/maintenance.log" 2>&1 &
	sleep 1
	if pgrep -f "$MAINT_SCRIPT" >/dev/null 2>&1; then
		log "Halaman pemeliharaan aktif di port $MAINT_PORT"
	else
		log "WARNING: halaman pemeliharaan gagal start (lihat $BACKUP_DIR/maintenance.log)"
	fi
}

# Wajib dipanggil sebelum app di-restart agar port bebas.
maintenance_stop() {
	pgrep -f "$MAINT_SCRIPT" >/dev/null 2>&1 || return 0
	pkill -f "$MAINT_SCRIPT" >/dev/null 2>&1 || true
	local i
	for i in 1 2 3 4 5 6 7 8 9 10; do
		pgrep -f "$MAINT_SCRIPT" >/dev/null 2>&1 || break
		sleep 0.5
	done
	pkill -9 -f "$MAINT_SCRIPT" >/dev/null 2>&1 || true
	log "Halaman pemeliharaan dimatikan"
}

# ClamAV (clamd ±1GB RSS di VPS 2GB) dimatikan permanen secara default. Alasan: tidak mendeteksi ancaman yang
# relevan di sini (SVG/XSS/XXE bukan malware; produksi 391 file "clean", 0 infected), dan pernah memicu OOM saat
# build. Pertahanan upload sekarang: daftar putih jenis file + magic bytes + re-encode gambar + penyapu karantina
# (server/lib/upload-policy.ts, upload-safety.ts, services/upload-sweeper.ts). App otomatis jalan tanpa clamd
# (status file "skipped"). Set HMPS_DISABLE_CLAMAV=0 untuk membiarkan clamd seperti semula.
disable_clamav_if_requested() {
	[[ "${HMPS_DISABLE_CLAMAV:-1}" == "1" ]] || return 0
	command -v systemctl >/dev/null 2>&1 || return 0
	# Jangan pernah dinyalakan lagi oleh start_heavy_services (sebelumnya: stop saat build lalu start di akhir)
	STOP_SERVICES="${STOP_SERVICES//clamav-daemon/}"
	local unit
	for unit in clamav-daemon.socket clamav-daemon.service clamav-freshclam.service; do
		systemctl list-unit-files "$unit" 2>/dev/null | grep -q "$unit" || continue
		# disable + mask tanpa syarat "is-enabled": socket activation / alias tetap bisa menyalakan clamd
		if systemctl mask --now "$unit" >/dev/null 2>&1; then
			log "ClamAV: $unit dinonaktifkan dan di-mask"
		else
			log "WARNING: gagal mask $unit"
		fi
	done
	if pgrep -x clamd >/dev/null 2>&1; then
		pkill -x clamd >/dev/null 2>&1 && log "ClamAV: proses clamd dihentikan" || log "WARNING: clamd masih berjalan"
	fi
}

stop_heavy_services() {
	command -v systemctl >/dev/null 2>&1 || return 0
	for svc in $STOP_SERVICES; do
		if systemctl is-active --quiet "$svc" 2>/dev/null; then
			systemctl stop "$svc" >/dev/null 2>&1 || true
			SERVICES_STOPPED="$SERVICES_STOPPED $svc"
			log "systemctl stop: $svc (hemat RAM saat build)"
		fi
	done
	if command -v free >/dev/null 2>&1; then
		free -h | sed 's/^/[hmps-deploy] /' || true
	fi
}

# Nyalakan lagi service yang tadi di-stop. clamd ditunggu sampai socket siap SEBELUM app
# di-restart: file-scanner meng-cache status ClamAV saat init, jadi app tidak boleh start duluan.
start_heavy_services() {
	[[ -n "${SERVICES_STOPPED// /}" ]] || return 0
	for svc in $SERVICES_STOPPED; do
		systemctl start "$svc" >/dev/null 2>&1 && log "systemctl start: $svc" || log "WARNING: gagal start $svc"
		if [[ "$svc" == clamav-daemon ]]; then
			local waited=0
			while [[ ! -S "$CLAMD_SOCKET" ]] && [[ "$waited" -lt "$CLAMD_READY_TIMEOUT" ]]; do
				sleep 3
				waited=$((waited + 3))
			done
			if [[ -S "$CLAMD_SOCKET" ]]; then
				log "clamd siap (${waited}s)"
			else
				log "WARNING: socket clamd belum siap setelah ${CLAMD_READY_TIMEOUT}s — app tetap di-restart"
			fi
		fi
	done
	SERVICES_STOPPED=""
}

pm2_start_apps() {
	start_heavy_services
	maintenance_stop
	if ! command -v pm2 >/dev/null 2>&1; then
		return 1
	fi
	local started=0
	for app in $PM2_APPS; do
		if pm2 describe "$app" >/dev/null 2>&1; then
			pm2 restart "$app"
			log "pm2 restart: $app"
			started=1
		else
			log "pm2 skip start (tidak ada): $app"
		fi
	done
	[[ "$started" -eq 1 ]]
}

wait_healthy() {
	local i code
	for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
		code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 4 "$HEALTH_URL" 2>/dev/null || echo 000)"
		if [[ "$code" == "200" ]]; then
			log "Health OK ($HEALTH_URL → 200) after ${i}s"
			return 0
		fi
		log "Health wait ${i}/12 ($HEALTH_URL → ${code})"
		sleep 2
	done
	log "Health FAIL ($HEALTH_URL tidak 200)"
	return 1
}

paths_need_runtime_build() {
	local changed="$1"
	[[ -z "$changed" ]] && return 1
	printf '%s\n' "$changed" | grep -Eq \
		'^(client/|server/|shared/|db/|public/|package-lock\.json|vite\.config|tailwind\.config|postcss\.config|tsconfig|index\.html)'
}

paths_need_npm() {
	local changed="$1"
	[[ -z "$changed" ]] && return 1
	# Hanya lockfile = dependency berubah. Bump version di package.json tidak perlu npm/build.
	printf '%s\n' "$changed" | grep -Eq '^package-lock\.json$'
}

vite_missing() {
	# Bin harus bisa dieksekusi. package.json sisa tanpa .bin/vite = false negative (lalu `vite: not found`).
	[[ ! -x "$APP_DIR/node_modules/.bin/vite" ]]
}

dist_matches_head() {
	local head="$1"
	[[ -f "$BUILT_HEAD_FILE" ]] || return 1
	[[ -f "$APP_DIR/dist/public/index.html" ]] || return 1
	local built
	built="$(cat "$BUILT_HEAD_FILE" 2>/dev/null)"
	[[ "$built" == "$head" ]] && return 0
	# Ops/docs-only: dist runtime masih valid — update marker tanpa rebuild
	if git cat-file -e "${built}^{commit}" 2>/dev/null &&
		git diff --quiet "$built" "$head" -- \
			client/ server/ shared/ db/ public/ package-lock.json \
			vite.config.ts tailwind.config.js postcss.config.js tsconfig.json index.html 2>/dev/null; then
		log "Runtime unchanged since $(git rev-parse --short "$built") — dist valid for $(git rev-parse --short "$head")"
		echo "$head" > "$BUILT_HEAD_FILE"
		return 0
	fi
	return 1
}

run_build_with_retry() {
	local attempt max="${HMPS_BUILD_RETRIES:-2}"
	# Batas terukur: di bawah 900 bangun gagal, di atas 1000 server 2 GB kehabisan RAM. GOMEMLIMIT untuk esbuild.
	export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=960}"
	export GOMEMLIMIT="${GOMEMLIMIT:-150MiB}"
	for attempt in $(seq 1 "$max"); do
		log "npm run build (attempt ${attempt}/${max})"
		if npm run build 2>&1 | tee -a "$BACKUP_DIR/build.log"; then
			return 0
		fi
		log "Build attempt ${attempt} gagal"
		[[ "$attempt" -lt "$max" ]] || return 1
		sleep 8
		npm_install_with_dev || true
	done
	return 1
}

npm_install_with_dev() {
	# PM2 auto-deploy jalan dengan NODE_ENV=production → npm memangkas devDeps (vite).
	export NPM_CONFIG_PRODUCTION=false
	unset NODE_ENV
	if [[ -f package-lock.json ]]; then
		npm install --include=dev --no-audit --no-fund --prefer-offline --maxsockets 1 \
			|| npm install --include=dev --no-audit --no-fund --maxsockets 1
	else
		npm install --include=dev --no-audit --no-fund --maxsockets 1
	fi
	if vite_missing; then
		log "vite bin masih hilang setelah npm install — pasang vite+esbuild eksplisit"
		npm install vite@5.4.9 esbuild@0.24.0 --no-audit --no-fund --maxsockets 1
	fi
	if vite_missing; then
		log "FATAL: node_modules/.bin/vite tidak ada. Jangan lanjut build."
		return 1
	fi
}

cd "$APP_DIR"
mkdir -p "$BACKUP_DIR"

# Swap mencegah OOM silent kill saat vite build (VPS 2GB sering swap=0).
# Catatan: server produksi = container OpenVZ → swapon "Operation not permitted"; skrip hanya memberi warning.
if [[ -f "$APP_DIR/ops/ensure-swap.sh" ]]; then
	bash "$APP_DIR/ops/ensure-swap.sh" || log "ensure-swap warning (non-fatal)"
fi

export NVM_DIR="${NVM_DIR:-/root/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then
	# shellcheck disable=SC1091
	. "$NVM_DIR/nvm.sh"
fi
export PATH="/root/.nvm/versions/node/v24.24.0/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:${PATH:-}"

PREV_HEAD="$(git rev-parse HEAD)"

log "=== 1/5 Backup file penting → $BACKUP_DIR"
for p in "${PROTECTED_PATHS[@]}"; do
	backup_item "$p"
done
backup_dist

log "=== 2/5 Sync code dari GitHub (origin/main)"
git fetch origin main
# Lepas stage dulu: media baru yang sudah di-`git add` (belum ter-push) menjadi untracked sehingga
# tidak dihapus oleh reset. Media juga sudah di-backup di langkah 1 dan dikembalikan di langkah 3.
git reset -q || true
# Media yang sudah dihapus di server tetapi penghapusannya belum ter-push (push media sekali sehari):
# reset --hard akan memunculkannya lagi, jadi dicatat lalu dihapus ulang di langkah 3. Aset tetap (3d, fonts) tetap dipulihkan.
DELETED_MEDIA="$BACKUP_DIR/deleted-media.txt"
git ls-files -z --deleted -- uploads attached_assets/{benner,community,general,organization,content,filosofi} > "$DELETED_MEDIA" || true
git reset --hard origin/main
NEW_HEAD="$(git rev-parse HEAD)"
CHANGED="$(git diff --name-only "$PREV_HEAD" "$NEW_HEAD" || true)"
log "HEAD $PREV_HEAD → $NEW_HEAD"

log "=== 3/5 Restore media + .env"
for p in "${PROTECTED_PATHS[@]}"; do
	restore_item "$p"
done
if [[ -s "$DELETED_MEDIA" ]]; then
	(cd "$APP_DIR" && xargs -0 rm -f -- < "$DELETED_MEDIA") || log "hapus ulang media warning (non-fatal)"
	log "Media yang sudah dihapus tetap terhapus: $(tr -cd '\0' < "$DELETED_MEDIA" | wc -c) berkas"
fi

# Pengaturan Nginx tambahan (hanya menyisipkan bila belum ada; aman diulang)
if [[ "${HMPS_APPLY_NGINX:-1}" == "1" && -f "$APP_DIR/ops/apply-nginx-thumb.sh" ]]; then
	bash "$APP_DIR/ops/apply-nginx-thumb.sh" || log "apply-nginx-thumb warning (non-fatal)"
fi
if [[ "${HMPS_APPLY_NGINX:-1}" == "1" && -f "$APP_DIR/ops/apply-nginx-sse.sh" ]]; then
	bash "$APP_DIR/ops/apply-nginx-sse.sh" || log "apply-nginx-sse warning (non-fatal)"
fi
if [[ "${HMPS_APPLY_NGINX:-1}" == "1" && -f "$APP_DIR/ops/apply-nginx-auth.sh" ]]; then
	bash "$APP_DIR/ops/apply-nginx-auth.sh" || log "apply-nginx-auth warning (non-fatal)"
fi

NEED_NPM=0
NEED_BUILD=0
if [[ "$PREV_HEAD" != "$NEW_HEAD" ]]; then
	if paths_need_npm "$CHANGED"; then
		NEED_NPM=1
		NEED_BUILD=1
	fi
	if paths_need_runtime_build "$CHANGED"; then
		NEED_BUILD=1
	fi
fi
if vite_missing; then
	log "vite tidak ada di node_modules — wajib npm install --include=dev"
	NEED_NPM=1
	NEED_BUILD=1
fi
if [[ "${HMPS_FORCE_REBUILD:-0}" == "1" ]]; then
	log "HMPS_FORCE_REBUILD=1 — paksa rebuild"
	NEED_BUILD=1
elif ! dist_matches_head "$NEW_HEAD"; then
	log "dist belum di-build untuk HEAD $(git rev-parse --short "$NEW_HEAD") — paksa rebuild (cegah git baru + bundle lama)"
	NEED_BUILD=1
fi

if [[ "$NEED_BUILD" -eq 0 && "$NEED_NPM" -eq 0 ]]; then
	log "=== skip npm/build === hanya docs/ops/skills atau sudah sync. App tetap jalan."
	disable_clamav_if_requested
	if ! wait_healthy; then
		log "App tidak sehat meski commit non-runtime — coba restart tanpa rebuild"
		pm2_start_apps || true
		wait_healthy || log "Masih gagal health. Cek pm2 logs hmps-app."
	fi
	log "Selesai (no rebuild). HEAD = $(git rev-parse --short HEAD) ($(git log -1 --format='%s'))"
	log "Backup tersimpan di: $BACKUP_DIR"
	rotate_backups
	exit 0
fi

log "=== 4/5 Stop apps → npm install --include=dev → build (low RAM)"
APPS_STOPPED=0
cleanup_start_apps() {
	local ec=$?
	log "=== 5/5 Start / restart apps (exit_code=${ec})"
	if [[ "$ec" -ne 0 ]]; then
		log "Install/build gagal — restore dist lama agar tidak 404/502"
		restore_dist
	fi
	maintenance_stop
	# Selalu nyalakan lagi service yang di-stop (clamd), termasuk bila build gagal
	start_heavy_services
	if [[ "$APPS_STOPPED" -eq 1 ]] || ! wait_healthy; then
		if pm2_start_apps; then
			:
		elif systemctl is-active --quiet hmps 2>/dev/null; then
			sudo systemctl restart hmps
		else
			log "Restart manual diperlukan (pm2 / systemctl)"
		fi
	fi
	if wait_healthy; then
		:
	else
		log "Health gagal — restore dist cadangan lalu restart lagi"
		restore_dist
		pm2_start_apps || true
		wait_healthy || log "Masih gagal. Cek: pm2 logs hmps-app --lines 40"
		# Build baru TIDAK jalan: jangan tandai HEAD sebagai built (agar dicoba ulang & terlihat)
		log "❌ Build baru gagal start — app berjalan dari dist LAMA. Cek: tail /var/log/hmps-error-0.log"
		# Cegah loop rebuild tiap 30 dtk untuk commit yang sama; commit berikutnya dicoba lagi
		echo "$NEW_HEAD" > "$APP_DIR/.deploy-failed-head"
		exit 1
	fi
	if [[ "$ec" -ne 0 ]]; then
		log "Deploy gagal setelah sync — app dihidupkan dari dist cadangan. Cek log npm/build."
		exit "$ec"
	fi
	if [[ "$APPS_STOPPED" -eq 1 ]]; then
		echo "$NEW_HEAD" > "$BUILT_HEAD_FILE"
		rm -f "$APP_DIR/.deploy-failed-head"
		log "Tandai dist built untuk HEAD $(git rev-parse --short "$NEW_HEAD")"
	fi
	log "Selesai. HEAD = $(git rev-parse --short HEAD) ($(git log -1 --format='%s'))"
	log "Backup tersimpan di: $BACKUP_DIR"
}
trap cleanup_start_apps EXIT

pm2_stop_apps
APPS_STOPPED=1
maintenance_start
disable_clamav_if_requested
stop_heavy_services

npm_install_with_dev
run_build_with_retry

trap - EXIT
cleanup_start_apps
rotate_backups
exit 0
