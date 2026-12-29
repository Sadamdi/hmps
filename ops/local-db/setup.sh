#!/usr/bin/env bash
# Pasang PostgreSQL lokal di server dan siapkan akun aplikasinya. Aman dijalankan ulang.
#   bash /var/www/hmps/ops/local-db/setup.sh
# Hasil: berkas akses root /root/.hmps-db.env berisi DATABASE_URL dan DATABASE_NAME untuk disalin ke .env aplikasi.
# Skrip ini tidak menghentikan situs dan tidak mengubah .env.
set -euo pipefail

DB_NAME="${HMPS_DB_NAME:-hmps}"
DB_USER="${HMPS_DB_USER:-hmps}"
SCHEMA="${HMPS_DB_SCHEMA:-main_site}"
OUT=/root/.hmps-db.env

say() { echo "[local-db] $*"; }
[[ $(id -u) -eq 0 ]] || { say "Jalankan sebagai root"; exit 1; }
[[ "$DB_NAME$DB_USER$SCHEMA" =~ ^[a-z0-9_]+$ ]] || { say "Nama hanya boleh huruf kecil, angka, dan garis bawah"; exit 1; }

say "1/4 Pasang PostgreSQL dari repo resmi sistem"
if ! command -v pg_lsclusters >/dev/null; then
	# NEEDRESTART_MODE=l: jangan ikut memulai ulang layanan lain
	export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l
	apt-get update -qq
	apt-get install -y -qq --no-install-recommends postgresql >/dev/null
fi
read -r VER CLUSTER PORT < <(pg_lsclusters -h | awk 'NR==1 {print $1, $2, $3}')
[[ "$VER" -ge 15 ]] || { say "Butuh PostgreSQL 15 ke atas, yang ada versi $VER"; exit 1; }

say "2/4 Setelan hemat memori, hanya 127.0.0.1"
cat >"/etc/postgresql/$VER/$CLUSTER/conf.d/hmps.conf" <<CONF
listen_addresses = '127.0.0.1'
max_connections = 40
shared_buffers = 128MB
work_mem = 8MB
maintenance_work_mem = 48MB
effective_cache_size = 384MB
max_wal_size = 512MB
random_page_cost = 1.1
max_parallel_workers_per_gather = 0
jit = off
statement_timeout = 60s
idle_in_transaction_session_timeout = 60s
CONF
systemctl enable --quiet "postgresql@$VER-$CLUSTER"
systemctl restart "postgresql@$VER-$CLUSTER"

say "3/4 Akun dan database aplikasi (sandi acak, tidak ditampilkan)"
sql() { (cd / && runuser -u postgres -- psql -p "$PORT" -v ON_ERROR_STOP=1 -qAt "$@"); }
if [[ ! -s "$OUT" ]]; then
	PASSWORD=$(openssl rand -hex 32)
	if [[ $(sql -c "select 1 from pg_roles where rolname='$DB_USER'") != 1 ]]; then sql -c "create role $DB_USER login"; fi
	# Lewat stdin agar sandi tidak terlihat di daftar proses
	echo "alter role $DB_USER password '$PASSWORD'" | sql
	umask 077
	printf 'DATABASE_URL="postgres://%s:%s@127.0.0.1:%s/%s"\nDATABASE_NAME="%s"\n' "$DB_USER" "$PASSWORD" "$PORT" "$DB_NAME" "$SCHEMA" >"$OUT"
fi
if [[ $(sql -c "select 1 from pg_database where datname='$DB_NAME'") != 1 ]]; then
	sql -c "create database $DB_NAME owner $DB_USER encoding 'UTF8' template template0"
fi

say "4/4 Periksa sambungan"
# shellcheck disable=SC1090
. "$OUT"
PGCONNECT_TIMEOUT=5 psql "$DATABASE_URL" -qAt -c 'select 1' >/dev/null
say "SELESAI. PostgreSQL $VER siap di port $PORT. Akses ada di $OUT (hanya root)."
