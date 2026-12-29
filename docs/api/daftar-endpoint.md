# Daftar Endpoint

> Dibuat otomatis oleh `npx tsx ops/openapi/build.mts`. Jangan diubah langsung: ubah `ops/openapi/catalog.mts`.

Semua endpoint, siapa yang boleh memakai, dan letak kodenya. Contoh isi dan balasannya ada di `/api-docs` (`docs/openapi.json`). Aturan umum (komunitas, format balasan, galat) ada di [endpoints.md](endpoints.md).

## auth

Masuk, keluar, sesi, sandi, dan profil pengurus.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/auth/login` | Masuk sebagai pengurus (username dan sandi) | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/auth/me` | Akun yang sedang masuk | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/auth/permissions` | Daftar izin akun yang sedang masuk | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/auth/sessions` | Perangkat yang sedang masuk dengan akun ini | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/auth/login-targets` | Situs dan komunitas yang bisa dipilih saat masuk | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/auth/firebase-config` | Pengaturan publik untuk tombol Masuk dengan Google | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/logout` | Keluar | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/refresh-permissions` | Muat ulang izin setelah perannya diubah | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/sessions/revoke` | Keluarkan satu perangkat | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/revoke-all-sessions` | Keluarkan semua perangkat | Pengurus yang sudah masuk | `server/routes.ts` |
| `PUT /api/auth/profile` | Ubah nama dan jabatan yang tampil | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/change-password` | Ganti sandi dengan sandi lama | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/change-password/request-otp` | Kirim kode untuk ganti sandi | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/change-password/confirm` | Ganti sandi dengan kode dari email | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/change-email/request-otp` | Kirim kode untuk ganti email | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/change-email/confirm` | Ganti email dengan kode | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/auth/forgot-password/request-otp` | Lupa sandi: kirim kode | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/forgot-password/verify-otp` | Lupa sandi: periksa kode | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/forgot-password/confirm` | Lupa sandi: simpan sandi baru | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/google/identify` | Akun mana saja yang memakai email Google ini | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/login/google` | Masuk sebagai pengurus dengan Google | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/auth/switch-to-staff` | Dari akun pembeli atau mahasiswa ke akun pengurus yang tertaut | Pengunjung toko atau pembeli | `server/routes.ts` |

## account

Menautkan akun pengurus, pembeli, dan mahasiswa milik orang yang sama.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/account/integration` | Akun yang tertaut dengan yang sedang masuk | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/account/link` | Tautkan akun lain | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/account/switch` | Pindah ke akun yang tertaut | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/account/unlink` | Lepas tautan akun | Pengurus yang sudah masuk | `server/routes.ts` |

## users

Akun pengurus.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/users` | Daftar akun pengurus | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/users` | Buat akun pengurus | Pengurus yang sudah masuk, dengan izin `users.create` | `server/routes.ts` |
| `PUT /api/users/{id}` | Ubah akun | Pengurus yang sudah masuk, dengan izin `users.edit` | `server/routes.ts` |
| `POST /api/users/{id}/email` | Ganti email akun | Pengurus yang sudah masuk, dengan izin `users.edit_email` | `server/routes.ts` |
| `POST /api/users/{id}/password` | Ganti sandi akun | Pengurus yang sudah masuk, dengan izin `users.edit_password` | `server/routes.ts` |
| `PUT /api/users/{id}/role` | Ganti peran akun | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/users/{id}/permission-overrides` | Izin khusus satu orang | Pengurus yang sudah masuk, dengan izin `roles.edit_other` | `server/routes.ts` |
| `PUT /api/users/{id}/permission-overrides` | Tambah atau cabut izin satu orang | Pengurus yang sudah masuk, dengan izin `roles.edit_other` | `server/routes.ts` |
| `DELETE /api/users/{id}` | Hapus akun | Pengurus yang sudah masuk, dengan izin `users.delete` | `server/routes.ts` |

## roles

Peran dan tingkatannya. Angka tingkat makin kecil makin tinggi.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/roles` | Daftar peran beserta izinnya | Pengurus yang sudah masuk, dengan izin `roles.view` | `server/routes.ts` |
| `GET /api/roles/assignable` | Peran yang boleh diberikan oleh akun ini | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/roles/levels` | Susunan tingkat peran | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/roles` | Buat peran | Pengurus yang sudah masuk, dengan izin `roles.create` | `server/routes.ts` |
| `POST /api/roles/create-with-shift` | Buat peran dan geser tingkat di bawahnya | Pengurus yang sudah masuk, dengan izin `roles.create` | `server/routes.ts` |
| `PUT /api/roles/{id}` | Ubah peran | Pengurus yang sudah masuk, dengan izin `roles.edit` | `server/routes.ts` |
| `DELETE /api/roles/{id}` | Hapus peran | Pengurus yang sudah masuk, dengan izin `roles.delete` | `server/routes.ts` |

## permissions

Daftar izin yang dikenal sistem.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/permissions` | Semua izin | Pengurus yang sudah masuk, dengan izin `roles.view` | `server/routes.ts` |
| `POST /api/permissions` | Tambah izin | Pengurus yang sudah masuk, dengan izin `roles.create` | `server/routes.ts` |

## admin

Perawatan khusus owner.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/admin/permissions/recompute-owner` | Lengkapi izin owner setelah ada izin baru | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/admin/migrate-community-media` | Rapikan letak media komunitas lama | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |

## berita

Berita himpunan. Komunitas memakai alamat yang sama dengan awalan /api/c/{slug}/.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/berita` | Daftar berita terbit | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/manage` | Semua berita untuk dashboard, termasuk konsep | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/berita/{id}` | Isi satu berita | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/{id}/{slug}` | Isi satu berita dengan alamat lengkapnya | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/slug/{slug}` | Isi berita menurut slug | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/slug/{slug}/events` | Event yang terkait dengan berita ini | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/slug/{slug}/related` | Berita serupa | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/{id}/events` | Event yang terkait, menurut id berita | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/berita/{id}/related` | Berita serupa, menurut id | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/berita` | Tulis berita | Pengurus yang sudah masuk | `server/routes.ts` |
| `PUT /api/berita/{id}` | Ubah berita | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/berita/{id}/attach-event` | Kaitkan berita dengan event | Pengurus yang sudah masuk | `server/routes.ts` |
| `DELETE /api/berita/{id}/attach-event/{eventId}` | Lepas kaitan berita dan event | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/berita/{id}/copy-to-event` | Buat event dari berita ini | Pengurus yang sudah masuk, dengan izin `events.create` | `server/routes.ts` |
| `DELETE /api/berita/{id}` | Pindahkan berita ke Sampah | Pengurus yang sudah masuk | `server/routes.ts` |

## events

Event dan subevent, dikelompokkan per tahun.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/events` | Semua event satu tahun untuk dashboard | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/events/published` | Event yang sudah terbit | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/events/active-home` | Event yang tampil di beranda | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/events/by-year/{year}` | Event satu tahun | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/events/year/{year}/slug/{slug}` | Isi event menurut tahun dan slug | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/events/{id}` | Isi satu event | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/events/{id}/related` | Event serupa | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/events` | Buat event | Pengurus yang sudah masuk, dengan izin `events.create` | `server/routes.ts` |
| `PATCH /api/events/{id}` | Ubah event | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/events/{id}/attach-berita` | Kaitkan event dengan berita | Pengurus yang sudah masuk | `server/routes.ts` |
| `DELETE /api/events/{id}/attach-berita/{beritaId}` | Lepas kaitan event dan berita | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/events/{id}/copy-to-berita` | Buat berita dari event ini | Pengurus yang sudah masuk | `server/routes.ts` |
| `DELETE /api/events/{id}` | Pindahkan event ke Sampah | Pengurus yang sudah masuk | `server/routes.ts` |

## event-years

Tahun event. Hanya tahun aktif yang tampil di beranda.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/event-years` | Daftar tahun event | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/event-years/{id}/events-count` | Jumlah event di satu tahun | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/event-years` | Tambah tahun | Pengurus yang sudah masuk, dengan izin `events.years_admin` | `server/routes.ts` |
| `PATCH /api/event-years/{id}` | Ubah tahun | Pengurus yang sudah masuk, dengan izin `events.years_admin` | `server/routes.ts` |
| `PATCH /api/event-years/{id}/activate` | Aktifkan tahun | Pengurus yang sudah masuk, dengan izin `events.years_admin` | `server/routes.ts` |
| `PATCH /api/event-years/{id}/deactivate` | Nonaktifkan tahun | Pengurus yang sudah masuk, dengan izin `events.years_admin` | `server/routes.ts` |
| `DELETE /api/event-years/{id}` | Hapus tahun beserta eventnya ke Sampah | Pengurus yang sudah masuk, dengan izin `events.years_admin` | `server/routes.ts` |

## library

Galeri foto dan video.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/library` | Daftar album terbit | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/library/manage` | Semua album untuk dashboard | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/library/{id}` | Isi satu album | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/library/slug/{slug}` | Isi album menurut slug | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/library/{id}/related` | Album serupa | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/library/{libraryId}/folder/{folderId}/files` | Isi folder Google Drive di dalam album | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/library` | Buat album | Pengurus yang sudah masuk, dengan izin `library.create` | `server/routes.ts` |
| `PUT /api/library/{id}` | Ubah album | Pengurus yang sudah masuk | `server/routes.ts` |
| `DELETE /api/library/{id}` | Pindahkan album ke Sampah | Pengurus yang sudah masuk | `server/routes.ts` |

## comments

Komentar pada berita, event, dan album. Tamu mengenali komentarnya lewat guestSecret yang disimpan di perangkatnya.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/comments/` | Komentar pada satu isi | Siapa saja, tanpa masuk | `server/routes/comments.ts` |
| `GET /api/comments/count` | Jumlah komentar | Siapa saja, tanpa masuk | `server/routes/comments.ts` |
| `GET /api/comments/manage` | Semua komentar pada satu isi, untuk pengurus | Pengurus yang sudah masuk, dengan izin `comments.manage` | `server/routes/comments.ts` |
| `POST /api/comments/` | Tulis komentar | Siapa saja, tanpa masuk | `server/routes/comments.ts` |
| `PATCH /api/comments/{id}` | Ubah komentar sendiri | Siapa saja, tanpa masuk | `server/routes/comments.ts` |
| `DELETE /api/comments/{id}` | Hapus komentar | Siapa saja, tanpa masuk | `server/routes/comments.ts` |

## sharing

Mengajak pengurus lain mengubah isi yang sama. entityType: berita, event, library, atau product.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/sharing/my-summary` | Isi yang dibagikan kepada saya | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `GET /api/sharing/notifications` | Pemberitahuan berbagi | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `GET /api/sharing/requestable` | Isi yang bisa diminta aksesnya | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `GET /api/sharing/users/search` | Cari pengurus untuk diundang | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `GET /api/sharing/{entityType}/{entityId}` | Siapa saja yang boleh mengubah isi ini | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `POST /api/sharing/{entityType}/{entityId}/invite` | Undang pengurus | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `POST /api/sharing/{entityType}/{entityId}/request` | Minta akses mengubah | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `POST /api/sharing/decision/{sharingId}` | Terima atau tolak permintaan | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `POST /api/sharing/notifications/read` | Tandai pemberitahuan sudah dibaca | Pengurus yang sudah masuk | `server/routes/sharing.ts` |
| `DELETE /api/sharing/{entityType}/{entityId}/access/{userId}` | Cabut akses seseorang | Pengurus yang sudah masuk | `server/routes/sharing.ts` |

## recycle

Sampah: isi yang dihapus disimpan 30 hari sebelum hilang selamanya.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/recycle` | Isi Sampah | Pengurus yang sudah masuk | `server/routes/recycle.ts` |
| `GET /api/recycle/{id}/picture` | Gambar kecil satu isi di Sampah | Pengurus yang sudah masuk | `server/routes/recycle.ts` |
| `POST /api/recycle/{id}/restore` | Pulihkan dari Sampah | Pengurus yang sudah masuk | `server/routes/recycle.ts` |
| `DELETE /api/recycle/{id}` | Hapus selamanya | Pengurus yang sudah masuk | `server/routes/recycle.ts` |

## assets

Berkas unggahan yang tidak dipakai lagi.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/assets/trash` | Berkas yang tidak terpakai dan pengaturannya | Owner | `server/routes/media-trash.ts` |
| `PUT /api/assets/trash` | Atur pembersihan otomatis | Owner | `server/routes/media-trash.ts` |
| `POST /api/assets/trash/run` | Bersihkan sekarang | Owner | `server/routes/media-trash.ts` |
| `POST /api/assets/trash/restore` | Kembalikan berkas | Owner | `server/routes/media-trash.ts` |

## upload

Mengunggah gambar dan berkas. Hasilnya alamat berkas yang bisa dipakai di isi.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/upload` | Unggah media halaman | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `POST /api/upload/content-image` | Gambar di dalam isi berita | Pengurus yang sudah masuk, dengan izin `berita.edit` | `server/routes.ts` |
| `POST /api/upload/berita-thumbnail` | Gambar sampul berita | Pengurus yang sudah masuk, dengan izin `berita.edit` | `server/routes.ts` |
| `POST /api/upload/berita-attachment` | Lampiran berita | Pengurus yang sudah masuk, dengan izin `berita.edit` | `server/routes.ts` |
| `POST /api/upload/event-content-image` | Gambar di dalam isi event | Pengurus yang sudah masuk, dengan izin `events.edit` | `server/routes.ts` |
| `POST /api/upload/filosofi` | Gambar bagian lambang di halaman Profil | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |

## gdrive

Membaca berkas Google Drive yang dibagikan untuk umum.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/gdrive/check-access` | Apakah tautannya terbuka untuk umum | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/gdrive/media-url` | Alamat untuk memutar atau menampilkan berkas | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/gdrive/folder-contents` | Isi satu folder | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/gdrive/stream/{fileId}` | Alirkan isi berkas | Siapa saja, tanpa masuk | `server/routes.ts` |

## og

Gambar pratinjau saat tautan dibagikan.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/og/berita/{hash}` | Gambar pratinjau berita | Siapa saja, tanpa masuk | `server/index.ts` |
| `GET /api/og/drive/{fileId}` | Gambar pratinjau dari Google Drive | Siapa saja, tanpa masuk | `server/index.ts` |

## organization

Kepengurusan: periode, jabatan, dan anggota.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/organization/periods` | Daftar periode | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/organization/overview` | Struktur lengkap satu periode | Siapa saja, tanpa masuk | `server/routes/ui-config.ts` |
| `GET /api/organization/members` | Anggota satu periode | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/organization/members/{id}` | Satu anggota | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/organization/chairs` | Ketua dari masa ke masa | Siapa saja, tanpa masuk | `server/routes/ui-config.ts` |
| `GET /api/organization/positions` | Jabatan semua periode | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/organization/positions/{period}` | Jabatan satu periode | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/organization/divisions/{period}` | Divisi satu periode | Siapa saja, tanpa masuk | `server/routes/ui-config.ts` |
| `POST /api/organization/periods` | Tambah periode | Pengurus yang sudah masuk, dengan izin `organization.manage_periods` | `server/routes.ts` |
| `POST /api/organization/positions` | Simpan jabatan satu periode | Pengurus yang sudah masuk, dengan izin `organization.manage_positions` | `server/routes.ts` |
| `POST /api/organization/positions/copy` | Salin jabatan dari periode lain | Pengurus yang sudah masuk, dengan izin `organization.manage_positions` | `server/routes.ts` |
| `POST /api/organization/structure/copy` | Salin jabatan dan divisi dari periode lain | Pengurus yang sudah masuk, dengan izin `organization.manage_positions` | `server/routes.ts` |
| `POST /api/organization/members` | Tambah anggota | Pengurus yang sudah masuk, dengan izin `organization.manage_members` | `server/routes.ts` |
| `PUT /api/organization/members/{id}` | Ubah anggota | Pengurus yang sudah masuk, dengan izin `organization.manage_members` | `server/routes.ts` |
| `DELETE /api/organization/members/{id}` | Pindahkan anggota ke Sampah | Pengurus yang sudah masuk, dengan izin `organization.manage_members` | `server/routes.ts` |
| `POST /api/organization/structure-auto-fill` | Baca susunan pengurus dari dokumen | Pengurus yang sudah masuk, dengan izin `organization.manage_members` | `server/routes.ts` |
| `POST /api/organization/structure-auto-fill/apply` | Terapkan pratinjau susunan | Pengurus yang sudah masuk, dengan izin `organization.manage_members` | `server/routes.ts` |
| `DELETE /api/organization/positions/{period}` | Hapus jabatan satu periode | Pengurus yang sudah masuk, dengan izin `organization.manage_positions` | `server/routes.ts` |
| `DELETE /api/organization/periods/{period}` | Pindahkan periode ke Sampah | Pengurus yang sudah masuk, dengan izin `organization.manage_periods` | `server/routes.ts` |

## divisions

Divisi per periode.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/divisions` | Divisi satu periode | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/divisions/available-positions` | Jabatan yang belum masuk divisi mana pun | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/divisions` | Buat divisi | Pengurus yang sudah masuk, dengan izin `divisions.create` atau `kelembagaan.edit` | `server/routes.ts` |
| `PUT /api/divisions/{id}` | Ubah divisi | Pengurus yang sudah masuk, dengan izin `divisions.edit` atau `kelembagaan.edit` | `server/routes.ts` |
| `PUT /api/divisions/order` | Urutkan divisi | Pengurus yang sudah masuk, dengan izin `divisions.edit` atau `kelembagaan.edit` | `server/routes.ts` |
| `POST /api/divisions/copy` | Salin divisi dari periode lain | Pengurus yang sudah masuk, dengan izin `divisions.create` | `server/routes.ts` |
| `DELETE /api/divisions/{id}` | Hapus divisi | Pengurus yang sudah masuk, dengan izin `divisions.delete` | `server/routes.ts` |

## home-images

Foto pengurus di pembuka beranda, per tahun.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/home-images` | Foto pembuka semua tahun | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/home-images/active` | Foto pembuka yang sedang dipakai | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/home-images` | Tambah tahun | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `PUT /api/home-images/{year}` | Ubah pengaturan tahun | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `POST /api/home-images/{year}/set-active` | Pakai tahun ini di beranda | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `POST /api/home-images/{year}/copy` | Salin ke tahun lain | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `POST /api/home-images/{year}/upload/{slot}` | Unggah spanduk satu tempat | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `POST /api/home-images/{year}/upload-person/{slot}` | Unggah foto orang satu tempat | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `POST /api/home-images/{year}/banner-render` | Buat spanduk dari foto | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `DELETE /api/home-images/{year}/slot/{slot}` | Hapus spanduk satu tempat | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `DELETE /api/home-images/{year}/person/{slot}` | Hapus foto orang satu tempat | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `DELETE /api/home-images/{year}` | Hapus tahun | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |

## prodi

Isi halaman Prodi: profil, dosen, kurikulum, kalender, skripsi, beasiswa, dan pengumuman.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/prodi` | Semua isi halaman Prodi | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/prodi/preview` | Tampilkan dokumen dari situs kampus | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/prodi/curriculum/{year}` | Mata kuliah satu kurikulum | Pengurus yang sudah masuk, dengan izin `prodi.view` | `server/routes.ts` |
| `GET /api/prodi/manage` | Isi Prodi untuk disunting | Pengurus yang sudah masuk, dengan izin `prodi.view` | `server/routes.ts` |
| `PUT /api/prodi/manage` | Simpan isi Prodi | Pengurus yang sudah masuk, dengan izin `prodi.edit` | `server/routes.ts` |
| `POST /api/prodi/curriculum/year` | Tambah tahun kurikulum | Pengurus yang sudah masuk, dengan izin `prodi.edit` | `server/routes.ts` |
| `POST /api/prodi/sync/run` | Ambil data terbaru dari situs kampus | Pengurus yang sudah masuk, dengan izin `prodi.sync` | `server/routes.ts` |
| `POST /api/prodi/calendar/upload` | Unggah kalender akademik | Pengurus yang sudah masuk, dengan izin `prodi.sync` | `server/routes.ts` |
| `POST /api/prodi/upload/photo/member` | Unggah foto dosen | Pengurus yang sudah masuk, dengan izin `prodi.edit` | `server/routes.ts` |
| `POST /api/prodi/upload/photo/lab` | Unggah foto laboratorium | Pengurus yang sudah masuk, dengan izin `prodi.edit` | `server/routes.ts` |
| `POST /api/prodi/upload/photo/org-structure` | Unggah bagan struktur prodi | Pengurus yang sudah masuk, dengan izin `prodi.edit` | `server/routes.ts` |

## register

Pendaftaran komunitas baru dengan kode undangan.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/register/validate-code` | Periksa kode undangan | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/register/upload` | Unggah logo saat mendaftar | Siapa saja, tanpa masuk | `server/routes.ts` |
| `POST /api/register/community` | Daftarkan komunitas | Siapa saja, tanpa masuk | `server/routes.ts` |

## registration

Kode undangan dan daftar komunitas.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/registration/codes` | Daftar kode undangan | Pengurus yang sudah masuk, dengan izin `registration.view` | `server/routes.ts` |
| `POST /api/registration/codes` | Buat kode undangan | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `PATCH /api/registration/codes/{id}` | Perpanjang atau ganti kode | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `DELETE /api/registration/codes/{id}` | Cabut kode | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `DELETE /api/registration/codes/{id}/permanent` | Hapus kode selamanya | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `GET /api/registration/communities` | Daftar komunitas | Pengurus yang sudah masuk, dengan izin `registration.view` | `server/routes.ts` |
| `GET /api/registration/communities/health` | Keadaan database tiap komunitas | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `PUT /api/registration/communities/{id}` | Ubah data komunitas | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `POST /api/registration/communities/{id}/repair` | Perbaiki akun owner komunitas | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `POST /api/registration/communities/{id}/request-delete-otp` | Hapus komunitas: kirim kode | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `POST /api/registration/communities/{id}/verify-delete-otp` | Hapus komunitas: periksa kode | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |
| `DELETE /api/registration/communities/{id}` | Hapus komunitas | Pengurus yang sudah masuk, dengan izin `registration.manage` | `server/routes.ts` |

## community

Owner komunitas menghapus komunitasnya sendiri. Dipakai dari alamat komunitas.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/community/request-delete-otp` | Hapus komunitas sendiri: kirim kode | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/community/verify-delete-otp` | Hapus komunitas sendiri: periksa kode | Pengurus yang sudah masuk | `server/routes.ts` |
| `DELETE /api/community` | Hapus komunitas sendiri | Pengurus yang sudah masuk | `server/routes.ts` |

## communities

Komunitas yang terdaftar.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/communities` | Daftar komunitas untuk umum | Siapa saja, tanpa masuk | `server/routes.ts` |

## info

Identitas situs atau komunitas.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/info` | Nama, logo, dan alamat situs ini | Siapa saja, tanpa masuk | `server/routes.ts` |

## settings

Pengaturan situs.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/settings` | Pengaturan umum situs | Siapa saja, tanpa masuk | `server/routes.ts` |
| `PUT /api/settings` | Ubah pengaturan umum | Pengurus yang sudah masuk | `server/routes.ts` |
| `PUT /api/settings/home-config` | Susunan beranda dan menu | Pengurus yang sudah masuk, dengan izin `home_settings.edit` | `server/routes.ts` |
| `PUT /api/settings/home-image-slots` | Tempat foto di pembuka beranda | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes.ts` |
| `PUT /api/settings/ui/{section}` | Pengaturan tampilan: maskot, tema, gerak, dan lainnya | Pengurus yang sudah masuk | `server/routes/ui-config.ts` |
| `POST /api/settings/ui/{section}/image` | Unggah gambar untuk pengaturan tampilan | Pengurus yang sudah masuk | `server/routes/ui-config.ts` |
| `GET /api/settings/middleware` | Batas permintaan dan perlindungan server | Pengurus yang sudah masuk | `server/routes.ts` |
| `PUT /api/settings/middleware` | Ubah batas permintaan | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/settings/reset` | Kembalikan pengaturan ke awal | Owner | `server/routes.ts` |

## backups

Cadangan bulanan.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/backups/monthly` | Daftar cadangan | Owner | `server/routes.ts` |
| `POST /api/backups/now` | Buat cadangan sekarang | Owner | `server/routes.ts` |
| `POST /api/backups/restore/request-otp` | Pulihkan cadangan: kirim kode | Owner | `server/routes.ts` |
| `POST /api/backups/restore/confirm` | Pulihkan cadangan | Owner | `server/routes.ts` |

## embed-domains

Situs yang boleh ditampilkan di dalam halaman.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/embed-domains/` | Daftar situs dan keputusannya | Pengurus yang sudah masuk, dengan izin `settings.view` | `server/routes/embed-domains.ts` |
| `POST /api/embed-domains/resolve` | Bolehkah tautan ini ditampilkan di dalam halaman | Siapa saja, tanpa masuk | `server/routes/embed-domains.ts` |
| `POST /api/embed-domains/{host}/decision` | Izinkan atau blokir satu situs | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes/embed-domains.ts` |
| `POST /api/embed-domains/{host}/reanalyze` | Periksa ulang satu situs | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes/embed-domains.ts` |
| `POST /api/embed-domains/{host}/undo` | Batalkan keputusan terakhir | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes/embed-domains.ts` |
| `DELETE /api/embed-domains/{host}` | Lupakan satu situs | Pengurus yang sudah masuk, dengan izin `settings.edit` | `server/routes/embed-domains.ts` |

## social-feed

Unggahan YouTube dan Instagram yang tampil di situs.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/social-feed/` | Unggahan terbaru untuk beranda | Siapa saja, tanpa masuk | `server/routes/social-feed.ts` |
| `GET /api/social-feed/items` | Semua unggahan satu akun | Siapa saja, tanpa masuk | `server/routes/social-feed.ts` |
| `GET /api/social-feed/manage` | Pengaturan dan keadaan sinkron | Pengurus yang sudah masuk, dengan izin `social_feed.view` | `server/routes/social-feed.ts` |
| `GET /api/social-feed/manage/logs` | Riwayat sinkron | Pengurus yang sudah masuk, dengan izin `social_feed.view` | `server/routes/social-feed.ts` |
| `PUT /api/social-feed/manage` | Ubah pengaturan sinkron | Pengurus yang sudah masuk, dengan izin `social_feed.edit` | `server/routes/social-feed.ts` |
| `POST /api/social-feed/sync` | Sinkron sekarang | Pengurus yang sudah masuk, dengan izin `social_feed.sync` | `server/routes/social-feed.ts` |
| `POST /api/social-feed/instagram-session` | Simpan sesi untuk membaca Instagram | Pengurus yang sudah masuk, dengan izin `social_feed.edit` | `server/routes/social-feed.ts` |

## chat

Chat dengan Enco. Riwayatnya disimpan per pengunjung.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/chat/new` | Mulai obrolan | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `GET /api/chat/all` | Daftar obrolan pengunjung ini | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `GET /api/chat/history` | Isi obrolan terakhir | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `GET /api/chat/{id}/messages` | Isi satu obrolan | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `POST /api/chat/message` | Kirim pesan | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `DELETE /api/chat/{id}` | Hapus satu obrolan | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `DELETE /api/chat/` | Hapus semua obrolan pengunjung ini | Siapa saja, tanpa masuk | `server/routes/chat.ts` |
| `GET /api/chat/debug/apikeys` | Keadaan kunci AI, tanpa menampilkan isinya | Pengurus yang sudah masuk | `server/routes/chat.ts` |

## ai

Bantuan AI untuk menulis.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/ai/enhance-content` | Rapikan tulisan | Pengurus yang sudah masuk | `server/routes/ai-enhance.ts` |

## feedback

Masukan pengunjung dan laporan bug pengurus.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/feedback/config` | Tujuan dan jenis masukan yang tersedia | Siapa saja, tanpa masuk | `server/routes/feedback.ts` |
| `GET /api/feedback/public` | Masukan yang ditampilkan di situs | Siapa saja, tanpa masuk | `server/routes/feedback.ts` |
| `GET /api/feedback/ratings` | Rata-rata penilaian | Siapa saja, tanpa masuk | `server/routes/feedback.ts` |
| `POST /api/feedback/` | Kirim masukan | Siapa saja, tanpa masuk | `server/routes/feedback.ts` |
| `PATCH /api/feedback/own/{id}` | Ubah masukan sendiri | Siapa saja, tanpa masuk | `server/routes/feedback.ts` |
| `DELETE /api/feedback/own/{id}` | Hapus masukan sendiri | Siapa saja, tanpa masuk | `server/routes/feedback.ts` |
| `GET /api/feedback/manage` | Semua masukan | Pengurus yang sudah masuk, dengan izin `feedback.view` | `server/routes/feedback.ts` |
| `GET /api/feedback/manage/config` | Pengaturan formulir masukan | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `GET /api/feedback/manage/counts-by-target` | Jumlah masukan per tujuan | Pengurus yang sudah masuk, dengan izin `feedback.view` | `server/routes/feedback.ts` |
| `GET /api/feedback/manage/ratings` | Rincian penilaian | Pengurus yang sudah masuk, dengan izin `feedback.view` | `server/routes/feedback.ts` |
| `PATCH /api/feedback/manage/config` | Ubah formulir masukan | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `PATCH /api/feedback/manage/footer-display` | Atur tampilan masukan di kaki halaman | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `PATCH /api/feedback/manage/{id}` | Pindahkan masukan ke tujuan lain | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `PATCH /api/feedback/manage/{id}/visibility` | Tampilkan atau sembunyikan | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `POST /api/feedback/manage/{id}/reply` | Balas masukan | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `POST /api/feedback/manage/{id}/decision` | Tandai diterima atau ditolak | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `DELETE /api/feedback/manage/{id}` | Hapus masukan | Pengurus yang sudah masuk, dengan izin `feedback.manage` | `server/routes/feedback.ts` |
| `POST /api/feedback/bug-report` | Lapor bug | Pengurus yang sudah masuk | `server/routes/feedback.ts` |
| `GET /api/feedback/bug-report/list` | Daftar laporan bug | Pengurus yang sudah masuk | `server/routes/feedback.ts` |
| `GET /api/feedback/bug-report/count` | Jumlah laporan yang belum selesai | Pengurus yang sudah masuk | `server/routes/feedback.ts` |
| `POST /api/feedback/bug-report/{id}/reply` | Balas laporan bug | Pengurus yang sudah masuk | `server/routes/feedback.ts` |
| `PATCH /api/feedback/bug-report/{id}/status` | Ubah status laporan | Pengurus yang sudah masuk | `server/routes/feedback.ts` |
| `DELETE /api/feedback/bug-report/{id}` | Hapus laporan | Pengurus yang sudah masuk | `server/routes/feedback.ts` |

## notifications

Pemberitahuan di peramban.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/notifications/preferences` | Pemberitahuan apa saja yang aktif | Pengurus yang sudah masuk | `server/routes/notifications.ts` |
| `PATCH /api/notifications/preferences` | Ubah pilihan pemberitahuan | Pengurus yang sudah masuk | `server/routes/notifications.ts` |
| `GET /api/notifications/stream` | Aliran pemberitahuan langsung (SSE) | Siapa saja, tanpa masuk | `server/routes/notifications.ts` |
| `GET /api/notifications/stream/stats` | Jumlah sambungan terbuka | Pengurus yang sudah masuk | `server/routes/notifications.ts` |
| `GET /api/notifications/webpush/vapid-key` | Kunci publik untuk berlangganan | Siapa saja, tanpa masuk | `server/routes/notifications.ts` |
| `POST /api/notifications/webpush/subscribe` | Berlangganan dari peramban ini | Siapa saja, tanpa masuk | `server/routes/notifications.ts` |
| `GET /api/notifications/webpush/subscription-status` | Apakah peramban ini berlangganan | Siapa saja, tanpa masuk | `server/routes/notifications.ts` |
| `DELETE /api/notifications/webpush/unsubscribe` | Berhenti berlangganan | Siapa saja, tanpa masuk | `server/routes/notifications.ts` |

## public

Bahan bicara Enco dan status tautan Prodi.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/mascot/facts` | Fakta yang diceritakan Enco | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/mascot/picks` | Isi yang bisa disarankan Enco: berita, event, karya, produk, beasiswa, video | Siapa saja, tanpa masuk | `server/routes.ts` |
| `GET /api/mascot/tips` | Kabar kerja untuk pengurus di dashboard | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/prodi/link-status` | Tautan Prodi yang sedang tidak bisa dibuka | Siapa saja, tanpa masuk | `server/routes.ts` |

## stats

Angka di beranda.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/stats` | Jumlah berita, event, anggota, dan pengunjung | Siapa saja, tanpa masuk | `server/routes.ts` |

## karya

Ruang Mahasiswa: akun mahasiswa, karya, profil, dan tautan pendek.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/karya/public/projects` | Daftar karya | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/public/projects/{slug}` | Isi satu karya | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/public/categories` | Kategori karya | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/public/tags` | Tag karya | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/public/tags/{tag}` | Karya dengan satu tag | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/public/students` | Daftar mahasiswa | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/public/students/{username}` | Profil satu mahasiswa | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/cover/{slug}` | Gambar sampul karya | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /thumb/karya/{width}/{slug}/{hash}.webp` | Sampul karya dalam ukuran kecil | Siapa saja, tanpa masuk | `` |
| `GET /api/karya/auth/config` | Pengaturan pendaftaran mahasiswa | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/auth/access` | Apakah pengunjung ini boleh masuk Ruang Mahasiswa | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/auth/me` | Akun mahasiswa yang sedang masuk | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/login` | Masuk sebagai mahasiswa | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/register` | Daftar akun mahasiswa | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/register/verify` | Daftar: periksa kode | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/google` | Masuk dengan Google | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/google/complete` | Lengkapi pendaftaran Google | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/from-buyer` | Dari akun pembeli yang tertaut | Pengunjung toko atau pembeli | `server/routes/karya.ts` |
| `POST /api/karya/auth/password-targets` | Akun mana saja yang cocok dengan email dan sandi ini | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/password/otp` | Lupa sandi: kirim kode | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/password/reset` | Lupa sandi: simpan sandi baru | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/password/change` | Ganti sandi: kirim kode | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/password/change/confirm` | Ganti sandi: periksa kode | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/activation/resend` | Kirim ulang email aktivasi | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/activation/resend-public` | Kirim ulang aktivasi tanpa masuk | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `GET /api/karya/auth/sessions` | Perangkat yang sedang masuk | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `DELETE /api/karya/auth/sessions/{id}` | Keluarkan satu perangkat | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/sessions/revoke-others` | Keluarkan perangkat lain | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/delete/otp` | Hapus akun: kirim kode | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/delete` | Hapus akun | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/auth/logout` | Keluar | Siapa saja, tanpa masuk | `server/routes/karya.ts` |
| `PATCH /api/karya/me/profile` | Ubah profil | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/avatar` | Unggah foto profil | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/profile/preview` | Pratinjau profil publik | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/username-available` | Apakah nama pengguna masih kosong | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/profile/import` | Isi profil dari situs lain | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/profile/import-github` | Isi profil dari GitHub | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/stats` | Jumlah dilihat dan dibuka | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/projects` | Karya saya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/projects` | Buat karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/projects/{id}` | Satu karya untuk disunting | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/projects/{id}/preview` | Pratinjau karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `PATCH /api/karya/me/projects/{id}` | Ubah karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/projects/{id}/media` | Tambah gambar karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `DELETE /api/karya/me/projects/{id}/media/{mediaId}` | Hapus gambar karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/projects/{id}/contributors/sync` | Ambil kontributor dari repo | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/contributors/resolve` | Cari akun kontributor | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/contributions` | Karya orang lain yang mencantumkan saya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/contributions/{id}/visibility` | Tampilkan atau sembunyikan dari profil saya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/warnings/{id}/ack` | Tandai peringatan sudah dibaca | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/content-image` | Gambar di dalam cerita karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/link-preview` | Judul dan gambar dari sebuah tautan | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/repo-preview` | Keterangan repo dari tautannya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/me/shortlinks` | Tautan pendek saya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `POST /api/karya/me/shortlinks` | Buat tautan pendek | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `DELETE /api/karya/me/shortlinks/{id}` | Hapus tautan pendek | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `DELETE /api/karya/me/projects/{id}` | Hapus karya | Mahasiswa yang sudah masuk | `server/routes/karya.ts` |
| `GET /api/karya/admin/overview` | Ringkasan Ruang Mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.view` | `server/routes/karya.ts` |
| `GET /api/karya/admin/projects` | Karya untuk ditinjau | Pengurus yang sudah masuk, dengan izin `karya.view` | `server/routes/karya.ts` |
| `POST /api/karya/admin/projects/{id}/review` | Setujui, minta perbaikan, atau unggulkan karya | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `POST /api/karya/admin/projects/{id}/warn` | Kirim peringatan tentang karya | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `DELETE /api/karya/admin/projects/{id}` | Hapus karya | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `POST /api/karya/admin/projects/reclassify` | Tentukan ulang kategori karya | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `POST /api/karya/admin/contributors/sync` | Sinkron kontributor semua karya | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `GET /api/karya/admin/students` | Daftar akun mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.view` | `server/routes/karya.ts` |
| `GET /api/karya/admin/students/{id}` | Satu akun mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.view` | `server/routes/karya.ts` |
| `POST /api/karya/admin/students` | Buat akun mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `POST /api/karya/admin/students/{id}/moderate` | Tangguhkan atau blokir akun | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `POST /api/karya/admin/students/{id}/warn` | Kirim peringatan ke mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `DELETE /api/karya/admin/students/{id}` | Hapus akun mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `GET /api/karya/admin/shortlinks` | Tautan pendek untuk ditinjau | Pengurus yang sudah masuk, dengan izin `karya.view` | `server/routes/karya.ts` |
| `POST /api/karya/admin/shortlinks/{id}` | Setujui atau tolak tautan pendek | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `DELETE /api/karya/admin/shortlinks/{id}` | Hapus tautan pendek | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |
| `GET /api/karya/admin/settings` | Pengaturan Ruang Mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.view` | `server/routes/karya.ts` |
| `PATCH /api/karya/admin/settings` | Ubah pengaturan Ruang Mahasiswa | Pengurus yang sudah masuk, dengan izin `karya.manage` | `server/routes/karya.ts` |

## store

Encoder Store: katalog, keranjang, pesanan, ulasan, dan chat toko.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/store/public/settings` | Pengaturan toko untuk umum | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/products` | Daftar produk | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/products/{slug}` | Isi satu produk | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/products/{id}/reviews` | Ulasan satu produk | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/categories` | Kategori produk | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/bundles` | Daftar paket | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/bundles/{slug}` | Isi satu paket | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/campaigns` | Promo yang sedang berjalan | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/gdrive-image/{fileId}` | Gambar produk dari Google Drive | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/regional/provinces` | Daftar provinsi | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/regional/provinces/{code}/regencies` | Kabupaten dan kota | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/regional/regencies/{code}/districts` | Kecamatan | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/public/regional/districts/{code}/villages` | Kelurahan dan desa | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `POST /api/store/public/favorite` | Hitung suka pada produk | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `POST /api/store/public/view` | Hitung dilihat pada produk | Siapa saja, tanpa masuk | `server/routes/store.ts` |
| `GET /api/store/cart` | Isi keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/cart/items` | Tambah produk ke keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `PATCH /api/store/cart/items/{productId}` | Ubah jumlah produk | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `DELETE /api/store/cart/items/{productId}` | Keluarkan produk dari keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/cart/bundles` | Tambah paket ke keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `PATCH /api/store/cart/bundles/{bundleId}` | Ubah jumlah paket | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `DELETE /api/store/cart/bundles/{bundleId}` | Keluarkan paket dari keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/cart/draft` | Simpan data pemesan sementara | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/payment-preview` | Hitung total yang harus dibayar | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/shipping/quote` | Hitung ongkos kirim | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/checkout` | Buat pesanan dari keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/direct-checkout` | Beli langsung tanpa keranjang | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/buy-link` | Tautan WhatsApp untuk membeli | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `GET /api/store/my-orders` | Pesanan perangkat ini | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `GET /api/store/orders/{orderNo}` | Isi satu pesanan | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/orders/{orderNo}/payment-proof` | Unggah bukti bayar | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `GET /api/store/orders/{orderNo}/payment-proof/{paymentId}` | Lihat bukti bayar | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/orders/{orderNo}/cancel` | Batalkan pesanan | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/orders/{orderNo}/email` | Kirim ulang email pesanan | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `GET /api/store/orders/{orderNo}/reviews` | Ulasan dari satu pesanan | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/orders/{orderNo}/reviews` | Beri ulasan | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `PATCH /api/store/reviews/{id}` | Ubah ulasan sendiri | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `DELETE /api/store/reviews/{id}` | Hapus ulasan sendiri | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/reviews/{id}/report` | Laporkan ulasan | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/chats` | Kirim pesan ke toko | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `GET /api/store/chats/mine` | Obrolan saya dengan toko | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `POST /api/store/chats/mine/whatsapp` | Lanjutkan obrolan lewat WhatsApp | Pengunjung toko atau pembeli | `server/routes/store.ts` |
| `GET /api/store/admin/access-summary` | Yang boleh dilakukan akun ini di toko | Pengurus yang sudah masuk | `server/routes/store.ts` |
| `GET /api/store/admin/products` | Produk untuk dashboard | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `POST /api/store/admin/products` | Tambah produk | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/products/{id}` | Satu produk untuk disunting | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `PATCH /api/store/admin/products/{id}` | Ubah produk | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `PATCH /api/store/admin/products/reorder` | Urutkan produk | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/products/{id}/shares` | Pengurus yang boleh mengubah produk ini | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/products/{id}/shares` | Bagikan produk ke pengurus lain | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/shares/{shareId}` | Cabut akses produk | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/products/{id}` | Hapus produk (bisa dipulihkan) | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/products/{id}/restore` | Pulihkan produk | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/bundles` | Daftar paket untuk dashboard | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `POST /api/store/admin/bundles` | Buat paket | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/bundles/{id}` | Satu paket untuk disunting | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `PATCH /api/store/admin/bundles/{id}` | Ubah paket | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/bundles/{id}` | Hapus paket (bisa dipulihkan) | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/bundles/{id}/restore` | Pulihkan paket | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/categories` | Kategori untuk dashboard | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `POST /api/store/admin/categories` | Buat kategori | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `PATCH /api/store/admin/categories/{id}` | Ubah kategori | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/categories/{id}` | Hapus kategori | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/campaigns` | Daftar promo | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/campaigns` | Buat promo | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `PATCH /api/store/admin/campaigns/{id}` | Ubah promo | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/campaigns/{id}` | Hapus promo | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/orders` | Daftar pesanan | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/preorders` | Pesanan yang belum lunas | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `GET /api/store/admin/orders/export.xlsx` | Unduh pesanan sebagai Excel | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `PATCH /api/store/admin/orders/{orderNo}` | Ubah status pesanan | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/orders/{orderNo}/payments` | Catat pembayaran | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `PATCH /api/store/admin/orders/{orderNo}/payments/{paymentId}` | Setujui atau tolak pembayaran | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/orders/{orderNo}/payment-proof/{paymentId}` | Lihat bukti bayar | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `DELETE /api/store/admin/orders/{orderNo}` | Hapus satu pesanan | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/orders` | Hapus semua pesanan | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/customers` | Daftar pembeli | Pengurus yang sudah masuk, dengan izin `toko.customers.view` | `server/routes/store.ts` |
| `GET /api/store/admin/customers/{id}` | Satu pembeli | Pengurus yang sudah masuk, dengan izin `toko.customers.view` | `server/routes/store.ts` |
| `PATCH /api/store/admin/customers/{id}/status` | Blokir atau aktifkan pembeli | Pengurus yang sudah masuk, dengan izin `toko.customers.view` | `server/routes/store.ts` |
| `GET /api/store/admin/reviews` | Semua ulasan | Pengurus yang sudah masuk, dengan izin `toko.reviews.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/reviews/{id}/reports` | Laporan atas satu ulasan | Pengurus yang sudah masuk, dengan izin `toko.reviews.manage` | `server/routes/store.ts` |
| `PATCH /api/store/admin/reviews/{id}` | Sembunyikan atau tampilkan ulasan | Pengurus yang sudah masuk, dengan izin `toko.reviews.manage` | `server/routes/store.ts` |
| `DELETE /api/store/admin/reviews/{id}` | Hapus ulasan | Pengurus yang sudah masuk, dengan izin `toko.reviews.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/chats` | Obrolan pembeli | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `GET /api/store/admin/chats/{id}` | Isi satu obrolan | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `POST /api/store/admin/chats/{id}/messages` | Balas pembeli | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `PATCH /api/store/admin/chats/{id}` | Tutup atau buka obrolan | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `GET /api/store/admin/settings` | Pengaturan toko | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `PUT /api/store/admin/settings` | Ubah pengaturan toko | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `GET /api/store/admin/sheet-sync` | Keadaan sinkron ke Google Sheet | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/sheet-sync/test` | Coba sambungan Google Sheet | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/sheet-sync/resync` | Tulis ulang semua pesanan ke Sheet | Pengurus yang sudah masuk, dengan izin `toko.manage` | `server/routes/store.ts` |
| `POST /api/store/admin/upload-product-image` | Unggah gambar produk | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |
| `POST /api/store/admin/uploads/cleanup` | Hapus gambar unggahan yang batal dipakai | Pengurus yang sudah masuk, dengan izin `toko.view` | `server/routes/store.ts` |

## buyer

Akun pembeli.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/buyer/me` | Akun pembeli yang sedang masuk | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/login` | Masuk sebagai pembeli | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/register` | Daftar akun pembeli | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/register/resend` | Kirim ulang kode pendaftaran | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/register/verify` | Daftar: periksa kode | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/google` | Masuk dengan Google | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/google/complete` | Lengkapi pendaftaran Google | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/from-staff` | Dari akun pengurus ke akun pembeli | Pengurus yang sudah masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/link-staff/otp` | Tautkan akun pengurus: kirim kode | Pengurus yang sudah masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/link-staff/verify` | Tautkan akun pengurus: periksa kode | Pengurus yang sudah masuk | `server/routes/buyer.ts` |
| `PATCH /api/buyer/me` | Ubah profil pembeli | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `GET /api/buyer/addresses` | Alamat tersimpan | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `PUT /api/buyer/addresses` | Simpan alamat | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `GET /api/buyer/favorites` | Produk yang disukai | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `PUT /api/buyer/favorites` | Simpan produk yang disukai | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `GET /api/buyer/orders` | Pesanan pembeli ini | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/orders/claim` | Masukkan pesanan lama ke akun | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/password/otp` | Lupa sandi: kirim kode | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/password/reset` | Lupa sandi: simpan sandi baru | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |
| `POST /api/buyer/email/change` | Ganti email: kirim kode | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/email/verify` | Ganti email: periksa kode | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `GET /api/buyer/sessions` | Perangkat yang sedang masuk | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `DELETE /api/buyer/sessions/{id}` | Keluarkan satu perangkat | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/sessions/revoke-others` | Keluarkan perangkat lain | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/delete/otp` | Hapus akun: kirim kode | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/delete` | Hapus akun | Pengunjung toko atau pembeli | `server/routes/buyer.ts` |
| `POST /api/buyer/logout` | Keluar | Siapa saja, tanpa masuk | `server/routes/buyer.ts` |

## verify

Halaman yang dibuka dari tautan di email verifikasi.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/verify/info` | Untuk apa tautan verifikasi ini, dan apakah masih berlaku | Siapa saja, tanpa masuk | `server/routes/verify.ts` |

## dashboard

Angka dan keadaan server untuk dashboard.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/dashboard/stats` | Ringkasan jumlah isi | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/todo` | Yang perlu dikerjakan | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/activities` | Riwayat kegiatan pengurus | Pengurus yang sudah masuk | `server/routes.ts` |
| `POST /api/dashboard/log-activity` | Catat kegiatan | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/visitor-stats` | Jumlah pengunjung | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/active-visitors` | Pengunjung saat ini | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/berita-leaderboard` | Berita paling banyak dibaca | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/content-performance` | Kinerja tiap isi | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/engagement-heatmap` | Jam ramai pengunjung | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/login-attempts` | Percobaan masuk | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/security-monitor` | Kejadian keamanan | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/system-health` | Keadaan server | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/system-health/stream` | Keadaan server secara langsung (SSE) | Pengurus yang sudah masuk | `server/routes.ts` |
| `GET /api/dashboard/processes` | Proses di server | Pengurus yang sudah masuk | `server/routes.ts` |

## monitor

Pemantauan server dari luar. Memakai kunci khusus, bukan sesi pengurus.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/monitor/v1/ping` | Apakah server hidup | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/docs` | Petunjuk pemantauan | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/summary` | Ringkasan keadaan server | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/metrics` | Angka lengkap | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/history` | Riwayat angka | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/processes` | Proses di server | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/stream` | Angka secara langsung (SSE) | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `GET /api/monitor/v1/bench` | Hasil uji kecepatan terakhir | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |
| `POST /api/monitor/v1/bench` | Jalankan uji kecepatan | Siapa saja, tanpa masuk | `server/routes/monitor.ts` |

## system-errors

Catatan galat dari peramban dan server.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `POST /api/system-errors/report` | Laporkan galat dari peramban | Siapa saja, tanpa masuk | `server/routes/system-errors.ts` |
| `GET /api/system-errors/list` | Daftar galat | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |
| `GET /api/system-errors/count` | Jumlah galat yang belum ditangani | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |
| `GET /api/system-errors/{id}` | Satu galat | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |
| `PATCH /api/system-errors/{id}/status` | Tandai selesai | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |
| `POST /api/system-errors/{id}/analyze` | Minta AI menjelaskan galat | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |
| `POST /api/system-errors/cleanup-noise` | Bersihkan galat yang bukan masalah | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |
| `DELETE /api/system-errors/{id}` | Hapus catatan galat | Pengurus yang sudah masuk | `server/routes/system-errors.ts` |

## test

Uji perlindungan.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api/test/protection` | Apakah perlindungan server menyala | Siapa saja, tanpa masuk | `server/routes.ts` |

## docs

Dokumen ini.

| Endpoint | Kegunaan | Siapa | Kode |
|---|---|---|---|
| `GET /api-docs/spec` | Dokumen API lengkap dalam JSON | Pengurus yang sudah masuk, dengan izin `api_docs.view` | `server/swagger.ts` |
