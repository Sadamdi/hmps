# Panduan Swagger

Semua endpoint ada di `/api-docs`, lengkap dengan contoh yang langsung bisa dijalankan.

## Siapa yang boleh membuka

Hanya pengurus yang sudah masuk dan berizin **Buka API Docs** (`api_docs.view`): owner, admin, ketua, wakil ketua, dan Medinfo (perannya maupun divisinya). Yang belum masuk diantar ke halaman login lalu kembali ke sini; yang tidak berizin melihat penjelasannya. Akun komunitas, mahasiswa, dan pembeli tidak bisa.

Izinnya bisa dicabut atau diberikan ke peran lain di Dashboard > Role Management, atau ke satu orang lewat pengecualian. Yang dikunci adalah halaman dokumen dan contoh datanya; endpoint publik tetap terbuka karena dipakai situs.

## Memakai

1. Buka `/api-docs` setelah masuk sebagai pengurus. Baris paling atas menunjukkan kamu sedang masuk sebagai siapa. Sesi dari situs ini otomatis dipakai.
2. Buka satu endpoint, tekan **Execute**. Isinya sudah terisi.

| Yang terjadi otomatis | Penjelasan |
|-----------------------|------------|
| Endpoint baca memakai data asli | Alamat dan id diisi dari isi situs yang sedang terbit |
| Ubah dan hapus memakai id kosong | Jawabannya 404 dan data asli aman. Sesudah menjalankan endpoint **buat**, id barunya dipakai contoh ubah dan hapus |
| `acak000` | Diganti huruf acak supaya nama tidak kembar |
| Berkas yang tidak dipilih | Diisi gambar atau PDF contoh |
| Di situs asli | Sebelum menyimpan, mengubah, atau menghapus, muncul pertanyaan. Data yang dibuat benar-benar tersimpan |

Contoh yang memang akan ditolak (perlu kode OTP, akun Google, atau data yang belum ada) menyebut alasannya di keterangan endpoint itu.

Situs komunitas memakai endpoint yang sama dengan awalan `/api/c/<slug>/`.

## Menambah atau mengubah endpoint

1. Tulis rutenya di `server/routes.ts` atau `server/routes/`.
2. Tambahkan satu baris di grupnya, `ops/openapi/catalog.mts`:

   ```ts
   ['POST /catatan', 'Buat catatan', { b: { title: `Contoh ${R}` }, buat: 'catatan' }],
   ['PUT /catatan/{id}', 'Ubah catatan', { b: { title: 'Judul baru' } }],
   ```

3. Susun ulang dan periksa:

   ```bash
   npx tsx ops/openapi/build.mts
   npx tsx ops/verify/verify-openapi.mts
   ```

Siapa yang boleh memakai dan letak kodenya dibaca dari rute, jadi tidak ditulis di katalog. Penjaga izin baru yang belum dikenal ditambahkan di `NAMED` (`ops/openapi/routes.mts`).

| Kolom contoh | Isi |
|--------------|-----|
| `b`, `f`, `q`, `p`, `h` | Isi JSON, formulir, query, bagian alamat, header |
| `buat` | Jenis data yang dibuat, supaya id barunya dipakai contoh lain. Jenis baru didaftarkan di `API_ENTITIES` (`shared/api-examples.ts`) |
| `asli` | Endpoint tulis yang perlu data yang benar-benar ada |
| `harap` | Kode balasan yang wajar bila bukan 2xx |
| `siapa` | `umum`, `pengurus`, `pembeli`, atau `mahasiswa`, bila berbeda dari grupnya |
| `ket`, `lewati` | Penjelasan tambahan, dan alasan tidak dijalankan penguji |

## Menguji semua contoh

Penguji menekan Execute untuk semua endpoint. Ia membuat, mengubah, dan menghapus data, jadi hanya mau berjalan ke server uji di `localhost`. Jangan pakai salinan database yang masih dibutuhkan.

```bash
ALAMAT=http://localhost:5059 SESI=../sesi.json npx tsx ops/openapi/run.mts            # semuanya
ALAMAT=http://localhost:5059 SESI=../sesi.json npx tsx ops/openapi/run.mts berita     # satu bagian
ALAMAT=http://localhost:5059 SESI=../sesi.json npx tsx ops/openapi/run.mts --simpan   # simpan balasannya sebagai contoh
npx tsx ops/openapi/build.mts
```

`SESI` adalah berkas JSON di luar repo: `{ "owner": "<isi Cookie>", "pembeli": "...", "mahasiswa": "..." }`. Balasan yang disimpan sudah dibersihkan dari data asli; tetap baca ulang sebelum commit.

Halamannya sendiri diuji dengan `node .agents/tools/situs/swagger.mjs pc` dan `hp`, dan hak aksesnya dengan `node .agents/tools/situs/akses-swagger.mjs`.

## Berkas

| Berkas | Guna |
|--------|------|
| `ops/openapi/catalog.mts` | Sumber: judul dan contoh tiap endpoint |
| `ops/openapi/routes.mts` | Membaca rute dan izinnya dari kode |
| `ops/openapi/build.mts` | Menyusun `docs/openapi.json` dan `docs/api/daftar-endpoint.md`; `--periksa` hanya mencocokkan |
| `ops/openapi/run.mts`, `responses.json` | Penguji semua contoh, dan balasan yang disimpannya |
| `shared/api-examples.ts` | Id dan nilai pengganti pada contoh |
| `server/services/api-examples.ts` | Mengganti nilai itu dengan data asli saat `/api-docs` dibuka |
| `docs/api/swagger-bantu.js` | Bagian di peramban: baris masuk, id baru, berkas contoh, pertanyaan sebelum menyimpan |
| `server/swagger.ts` | Menyajikan halamannya |

`docs/openapi.json` dan `daftar-endpoint.md` adalah hasil. Jangan diubah langsung.
