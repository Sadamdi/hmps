# SOP 07 — Deployment HMPS

## Build & Run

```bash
npm run build
npm start
```

Build menghasilkan frontend Vite dan backend bundled ke `dist/` (termasuk `banner-render-service`).

### Proses terkait

| Process | Dev | Prod |
|---------|-----|------|
| Main app | `npm run dev` | `npm start` (port **5000**) |
| Banner render sidecar | `npm run dev:banner-render` | `npm run start:banner-render` |

### Production deploy (aktual)

Alur aman (auto + manual):

1. **Media baru di server** → `ops/auto-push-media.sh` commit+push (author Adam).
2. **Code baru di GitHub** → `git fetch` + `reset --hard origin/main` + restore media/`.env`.
3. **Hanya docs/skills/ops** → jangan stop app, jangan npm/build.
4. **Runtime baru** (`client/` `server/` `shared/` `db/` `public/` / lockfile) → backup `dist` → stop app (`hmps-app`, `himatif-banner`) **+ stop `clamav-daemon`** → `npm install --include=dev` → build → start `clamav-daemon` & tunggu socket `/var/run/clamav/clamd.ctl` siap (maks 180s) → restart app + healthcheck `:5000`. Jika build/health gagal → restore `dist` lama (hindari 404/502); clamd tetap dinyalakan lagi. **Tidak pernah di-stop:** `ssh`, `cloudflared` (jalur masuk situs), `nginx`, `pm2-root`, `hmps-auto-deploy`, akses remote. Selama build (~3–4 menit) port 5000 diisi **halaman pemeliharaan** (`ops/maintenance/server.cjs`, status 503 + `Retry-After`, API menjawab JSON) yang dinyalakan setelah app di-stop dan dimatikan sebelum app di-restart; matikan dengan `HMPS_MAINTENANCE_PAGE=0`. Halaman ini tidak menutupi crash di luar deploy. Perubahan skrip deploy berlaku pada deploy runtime berikutnya. Kelompokkan perubahan runtime dalam satu push.

| Jalur | Path | Perilaku |
|-------|------|----------|
| Manual | `cd /var/www/hmps && bash ops/deploy-server.sh` | Langkah 2–4 di atas |
| Auto watcher | PM2 `hmps-auto-deploy` → `/root/auto-deploy.js` | Tiap ~30s: langkah 1 lalu deploy jika `origin/main` lebih baru **atau** dist stale (`.deploy-built-head` ≠ HEAD) |
| Reboot | systemd `pm2-root.service` + `pm2 save` | Resurrect `hmps-app`, `himatif-banner`, `hmps-auto-deploy` |

VPS ~2 GB RAM, **container OpenVZ**: `swapon` ditolak (`Operation not permitted`) walau `/swapfile` 2GB ada — swap hanya bisa lewat panel/provider VPS. `ops/ensure-swap.sh` tetap dipanggil tiap deploy (hanya warning). Karena itu `clamd` (±1GB) di-stop saat build (`HMPS_STOP_SERVICES`, default `clamav-daemon`). Build retry 2x + `NODE_OPTIONS=--max-old-space-size=1280`. Jangan `npm ci` sambil app masih jalan.

**Dist stale (4.16.4+):** bila build gagal, trap restore dist lama → site tetap jalan tapi bundle lama. Auto-deploy **retry tiap 30s** sampai `.deploy-built-head` = HEAD. Update watcher: `bash ops/install-auto-deploy.sh` (salin `ops/auto-deploy.js` → `/root/auto-deploy.js`).

**Naik versi Node produksi (4.88.3):** pasang berdampingan (`nvm install <ver> --reinstall-packages-from=<lama>`), uji `require` modul native (`sharp`, `canvas`) dari `/var/www/hmps`, lalu `nvm alias default <ver>`, ganti `v24.x.y` di `ops/deploy-server.sh`, `ops/auto-deploy.js`, `ops/install-auto-deploy.sh`, `/root/auto-deploy.js`, dan `/etc/systemd/system/pm2-root.service` (+ `systemctl daemon-reload`). **PM2 memakai Node milik daemon-nya**, bukan `PATH` proses: mengubah `PATH` + `pm2 restart --update-env` TIDAK cukup. Jalankan `pm2 save`, lalu `pm2 update` dengan PM2 dari Node baru; jika daftar proses kosong sesudahnya, `pm2 resurrect`. Perkirakan situs 502 sekitar 2 menit. Cadangkan unit systemd, `auto-deploy.js`, dan `dump.pm2` dulu; versi Node lama dibiarkan terpasang untuk rollback.

**Wajib vite di `dependencies` + `--include=dev`:** `dist/index.js` dan `server/vite.ts` meng-import `vite`. Sejak 4.15.1 `vite`/`esbuild` ada di `dependencies`, tapi `NODE_ENV=production` dari PM2 tetap bisa memangkas bin lama. Script deploy meng-`unset NODE_ENV`, cek `node_modules/.bin/vite` **executable**, force-install vite jika bin hilang, dan FATAL sebelum build. Auto-deploy child env: `NODE_ENV=development` + `NPM_CONFIG_PRODUCTION=false`.

Auto-deploy **tidak** menyimpan secret; pakai `/var/www/hmps/.env` + credential git server. Script `*.sh` harus **LF**.

Tidak ada Docker/CI resmi di repo saat ini. Catatan ops lokal (gitignore): `docs/ops/`.

## Scripts di `package.json` (status)

| Script | Status |
|--------|--------|
| `dev`, `build`, `start`, `check` | Aktif / dipakai |
| `dev:banner-render`, `start:banner-render` | Aktif |
| `generate-sitemap`, `generate-favicon`, `deploy-seo` | Tercantum di package.json — **file script bisa hilang**; verifikasi sebelum dipakai di deploy |

## Required Env (tema)

- `NODE_ENV=production`
- `DATABASE_URL`, `DATABASE_NAME`, `DATABASE_BACKUP_URL`
- `JWT_SECRET`
- Email/SMTP untuk OTP
- Gemini / OpenAI-compatible keys untuk chat & error-monitor AI (sesuai fitur aktif)
- Google Drive credential path jika Drive aktif
- Daftar env database: `docs/features/12-runtime-infrastructure/03-database-bootstrap-backup-clients.md`
- VAPID / webpush keys jika push aktif
- ClamAV / file-scanner settings jika scanner aktif
- Trusted proxy / network settings sesuai `server/security.ts` & middleware

Jangan commit nilai secret. Credential JSON service account tidak boleh masuk source control.

## Runtime Requirements

- App server listen port `5000` behind reverse proxy (`nginx-himatif-encoder.conf`).
- Upload directories writable.
- `docs/openapi.json` dan static docs tersedia bila dipublish.
- Scheduler/cron berjalan pada process main app yang memang menjalankan jobs di `server/index.ts`.
- Jika banner-render dipakai production, pastikan process sidecar ikut di-PM2/systemd.

## Security

- HTTPS dan secure cookies di production.
- Jangan deploy dengan fallback secret.
- Review `nginx-himatif-encoder.conf`.
- Lindungi service account JSON dan backup dump di luar repo.

## Post-Deploy Smoke

- `/sitemap.xml`
- login/logout
- public berita/events/library + home social feed
- dashboard protected route
- tenant community route
- upload small image
- store product/cart route
- owner system-errors dashboard (jika monitoring aktif)
- banner-render health (jika sidecar aktif)

## Nginx untuk versi kecil gambar (`/thumb/`)

`ops/deploy-server.sh` menjalankan `ops/apply-nginx-thumb.sh` pada setiap deploy. Skrip hanya menyisipkan blok `location /thumb/` bila belum ada, mencadangkan konfigurasi ke `/var/backups/hmps-nginx`, menguji dengan `nginx -t`, dan mengembalikan cadangan bila gagal. Matikan dengan `HMPS_APPLY_NGINX=0`.

## Nginx untuk login Google (`/__/auth/`)

`ops/apply-nginx-auth.sh` ikut berjalan pada setiap deploy dengan pengaman yang sama. Skrip meneruskan `/__/auth/` ke pembantu login proyek yang namanya dibaca dari `FIREBASE_PROJECT_ID` di `.env`, supaya layar Google menampilkan himatif-encoder.com. Cookie pengunjung tidak ikut diteruskan. Selama `FIREBASE_AUTH_DOMAIN` memakai himatif-encoder.com, blok ini wajib ada: tanpa blok itu login Google berhenti. Saat memindah server, jalankan skrip ini sebelum situs dibuka.

## Nginx untuk notifikasi langsung (SSE)

`ops/apply-nginx-sse.sh` ikut berjalan pada setiap deploy dengan pengaman yang sama. Skrip menyamakan angka `limit_conn hmps_conn_sse` dengan `HMPS_NGINX_SSE_PER_IP` (bawaan 40) dan memberi jalur ini zona laju sendiri, `hmps_sse` (`HMPS_NGINX_SSE_RATE` 10 per detik, `HMPS_NGINX_SSE_BURST` 40). Sebelum 4.110.2 zonanya sama dengan `/api/` dengan cadangan 5, sehingga jatahnya habis oleh permintaan lain saat halaman dimuat dan sambungannya dijawab 503. Satu WiFi kampus berbagi satu IP, jadi angka kecil membuat pengunjung berikutnya tidak menerima notifikasi langsung.
