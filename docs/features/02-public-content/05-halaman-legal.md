# Kebijakan Privasi dan Ketentuan Layanan

| Item | Value |
|------|-------|
| Alamat | `/kebijakan-privasi`, `/ketentuan-layanan` (situs utama; berlaku juga untuk komunitas) |
| Isi | `shared/legal-pages.ts` |
| Halaman | `client/src/pages/legal.tsx` |
| HTML mesin pencari | `server/services/seo-html.ts`, sitemap dan judul di `server/index.ts` |
| Tautan | Footer publik (`components/public/footer.tsx`) dan bingkai masuk/daftar (`revamp/auth-frame.tsx`) |

## Mengubah isinya

1. Ubah teks di `shared/legal-pages.ts`, lalu ganti `updated` dengan tanggal hari itu.
2. Isinya harus sama dengan yang dilakukan kode. Perbarui bila ada data baru yang disimpan, masa simpan yang berubah, atau pihak lain baru yang ikut mengolah data.
3. Jangan menghapus atau memindahkan kedua alamat. Google memeriksanya untuk layar login, dan nama aplikasi bisa berhenti tampil bila halamannya hilang.

## Asal angka masa simpan

| Data | Masa simpan | Diatur di |
|------|-------------|-----------|
| Kunjungan halaman | 90 hari | `server/models/page-visit.ts` |
| Percobaan masuk | 90 hari | `server/models/login-attempt.ts` |
| Chat Enco | 7 hari sejak dibuat, minimal 3 hari sejak pesan terakhir | `server/models/chat.ts`, `server/services/chat-service.ts` |
