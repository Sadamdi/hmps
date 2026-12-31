import { HIMATIF_ADDRESS, HIMATIF_CONTACT_EMAIL } from './himatif-defaults';

/** Kebijakan privasi dan ketentuan layanan. Dipakai halaman React dan HTML untuk mesin pencari. */
export type LegalSection = { id: string; heading: string; paras: string[]; items?: string[]; links: { href: string; label: string }[] };
export type LegalPage = { path: string; title: string; seoTitle: string; line: string; description: string; updated: string; sections: LegalSection[] };

const MAIL = { href: `mailto:${HIMATIF_CONTACT_EMAIL}`, label: HIMATIF_CONTACT_EMAIL };

export const PRIVACY_PAGE: LegalPage = {
	path: '/kebijakan-privasi',
	title: 'Kebijakan Privasi',
	seoTitle: 'Kebijakan Privasi | Himatif Encoder',
	line: 'Data apa yang kami simpan, untuk apa, dan cara menghapusnya.',
	description: 'Cara Himatif Encoder mengumpulkan, memakai, menyimpan, dan menghapus data pengguna himatif-encoder.com.',
	updated: '2027-01-01',
	sections: [
		{
			id: 'pengelola',
			heading: 'Siapa kami',
			paras: [
				'Situs himatif-encoder.com dikelola Himpunan Mahasiswa Teknik Informatika (Himatif Encoder), UIN Maulana Malik Ibrahim Malang. Kebijakan ini berlaku untuk seluruh situs, termasuk Encoder Store, Ruang Mahasiswa, dan situs komunitas di dalamnya.',
				'Kami mengolah data pribadi mengikuti Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.',
			],
			links: [],
		},
		{
			id: 'data',
			heading: 'Data yang kami simpan',
			paras: ['Anda bisa membaca situs ini tanpa akun. Data berikut hanya tersimpan bila Anda memakai fiturnya:'],
			items: [
				'Akun: nama, email, dan password yang sudah diacak. Akun mahasiswa juga menyimpan NIM, username, dan profil yang Anda isi.',
				'Belanja: penerima, nomor telepon, alamat kirim, isi pesanan, bukti pembayaran, dan percakapan dengan penjual.',
				'Karya, komentar, dan masukan: isi yang Anda kirim beserta nama Anda. Masukan bisa dikirim tanpa nama.',
				'Chat dengan Enco: pesan dan gambar yang Anda kirim.',
				'Kunjungan: halaman yang dibuka, jenis perangkat, negara, dan situs asal. Alamat IP pada catatan kunjungan diacak.',
				'Keamanan: alamat IP dan jenis perangkat saat masuk, untuk mengenali percobaan masuk yang mencurigakan.',
			],
			links: [],
		},
		{
			id: 'google',
			heading: 'Masuk dengan Google',
			paras: [
				'Bila Anda memilih Masuk dengan Google, kami menerima nama, alamat email, foto profil, dan nomor pengenal akun dari Google. Kami tidak menerima password Google Anda, dan tidak bisa membuka Gmail, Drive, atau kontak Anda.',
				'Data itu hanya dipakai untuk mengenali akun Anda, membuat akun baru bila Anda mendaftar, dan mengisi nama serta foto profil. Kami tidak menjualnya dan tidak memakainya untuk iklan.',
				'Anda bisa memutus sambungan ini kapan saja lewat pengaturan akun Google.',
			],
			links: [{ href: 'https://myaccount.google.com/connections', label: 'Kelola sambungan akun Google' }],
		},
		{
			id: 'guna',
			heading: 'Untuk apa data dipakai',
			paras: [],
			items: [
				'Menjalankan akun, pesanan, pengiriman, dan karya Anda.',
				'Mengirim kode verifikasi, kabar pesanan, dan notifikasi yang Anda nyalakan.',
				'Menjawab pertanyaan lewat Enco atau pengurus.',
				'Mencegah penyalahgunaan dan memperbaiki kesalahan di situs.',
				'Melihat halaman mana yang paling sering dibaca.',
			],
			links: [],
		},
		{
			id: 'pihak-lain',
			heading: 'Pihak lain yang terlibat',
			paras: ['Kami tidak menjual data pribadi. Sebagian data diolah pihak lain sebatas yang diperlukan supaya fiturnya berjalan:'],
			items: [
				'Penyedia server, jaringan, penyimpanan cadangan, dan email.',
				'Google, untuk Masuk dengan Google.',
				'Layanan kecerdasan buatan yang menyusun jawaban Enco. Jangan menulis password atau data rahasia di chat.',
				'Jasa pengiriman, untuk pesanan yang dikirim.',
				'YouTube, Instagram, atau Google Drive, bila halaman yang Anda buka menampilkan isi dari sana.',
			],
			links: [],
		},
		{
			id: 'simpan',
			heading: 'Berapa lama disimpan',
			paras: [],
			items: [
				'Akun: selama masih dipakai, sampai Anda menghapusnya.',
				'Riwayat pesanan: tetap disimpan sebagai catatan keuangan toko, walau akunnya sudah dihapus.',
				'Chat dengan Enco: terhapus sendiri, sekitar satu minggu setelah percakapan dibuat atau beberapa hari setelah pesan terakhir.',
				'Catatan kunjungan dan percobaan masuk: 90 hari.',
				'Salinan cadangan: bisa memuat data yang sudah dihapus untuk sementara waktu, sampai salinannya diganti.',
			],
			links: [],
		},
		{
			id: 'cookie',
			heading: 'Cookie dan penyimpanan',
			paras: ['Cookie dipakai supaya Anda tetap masuk dan chat tidak terputus. Perangkat Anda juga menyimpan pilihan seperti tema gelap, isi keranjang, dan pengaturan Enco. Kami tidak memasang cookie iklan.'],
			links: [],
		},
		{
			id: 'hak',
			heading: 'Hak Anda dan hapus data',
			paras: ['Anda berhak melihat, membetulkan, dan menghapus data pribadi Anda.'],
			items: [
				'Pembeli: buka halaman Akun di Encoder Store, lalu pilih Hapus akun.',
				'Mahasiswa: buka Ruang Mahasiswa, masuk ke pengaturan akun, lalu hapus akunnya.',
				'Selain itu, kirim permintaan dari email yang terdaftar. Kami akan memastikan dulu bahwa permintaan itu memang dari Anda.',
			],
			links: [MAIL],
		},
		{
			id: 'keamanan',
			heading: 'Keamanan',
			paras: ['Sambungan ke situs ini terenkripsi, password disimpan dalam bentuk acak, dan data pengguna hanya bisa dibuka pengurus yang bertugas. Tidak ada sistem yang sepenuhnya kebal. Bila terjadi kebocoran yang menyangkut data Anda, kami akan memberi tahu Anda.'],
			links: [],
		},
		{
			id: 'kontak',
			heading: 'Perubahan dan kontak',
			paras: [`Bila kebijakan ini berubah, tanggal di bagian atas ikut diperbarui. Pertanyaan bisa dikirim lewat email atau ke ${HIMATIF_ADDRESS}.`],
			links: [MAIL],
		},
	],
};

export const TERMS_PAGE: LegalPage = {
	path: '/ketentuan-layanan',
	title: 'Ketentuan Layanan',
	seoTitle: 'Ketentuan Layanan | Himatif Encoder',
	line: 'Aturan memakai situs, akun, toko, dan Enco.',
	description: 'Aturan memakai himatif-encoder.com: akun, karya mahasiswa, Encoder Store, chat Enco, dan situs komunitas.',
	updated: '2027-01-01',
	sections: [
		{
			id: 'umum',
			heading: 'Tentang layanan ini',
			paras: ['Situs himatif-encoder.com dikelola Himpunan Mahasiswa Teknik Informatika (Himatif Encoder), UIN Maulana Malik Ibrahim Malang. Dengan memakai situs ini, Anda setuju dengan ketentuan di halaman ini dan Kebijakan Privasi.'],
			links: [{ href: '/kebijakan-privasi', label: 'Baca Kebijakan Privasi' }],
		},
		{
			id: 'akun',
			heading: 'Akun',
			paras: [],
			items: [
				'Isi data yang benar dan pakai email milik Anda sendiri.',
				'Jaga password Anda. Jangan meminjamkan akun kepada orang lain.',
				'Akun mahasiswa hanya untuk mahasiswa Teknik Informatika UIN Malang.',
				'Akun yang disalahgunakan bisa ditangguhkan atau diblokir. Alasannya ditampilkan saat Anda mencoba masuk.',
			],
			links: [],
		},
		{
			id: 'kiriman',
			heading: 'Karya, komentar, dan masukan',
			paras: ['Karya yang Anda unggah tetap milik Anda. Dengan mengunggahnya, Anda mengizinkan kami menampilkannya di situs ini dan membagikan tautannya. Izin itu berakhir setelah karyanya Anda hapus.'],
			items: [
				'Unggah hanya karya Anda sendiri, atau yang memang boleh Anda bagikan.',
				'Dilarang mengirim isi yang melanggar hukum, menghina, menipu, memuat data pribadi orang lain, atau berisi program berbahaya.',
				'Pengurus boleh menyembunyikan atau menghapus kiriman yang melanggar.',
			],
			links: [],
		},
		{
			id: 'toko',
			heading: 'Encoder Store',
			paras: [],
			items: [
				'Harga, stok, ukuran, dan perkiraan waktu mengikuti yang tertulis di halaman produk saat Anda memesan.',
				'Pesanan yang belum dibayar sampai batas waktunya bisa dibatalkan otomatis.',
				'Pembayaran diperiksa pengurus sebelum pesanan diproses.',
				'Bila barang salah, rusak, atau tidak sampai, hubungi penjual lewat chat pesanan dan sertakan foto. Penukaran atau pengembalian dana dibicarakan di sana.',
			],
			links: [],
		},
		{
			id: 'enco',
			heading: 'Chat Enco',
			paras: ['Jawaban Enco disusun kecerdasan buatan dan bisa salah. Untuk urusan penting seperti jadwal, biaya, atau syarat akademik, periksa lagi ke sumber resmi kampus atau tanyakan ke pengurus.'],
			links: [],
		},
		{
			id: 'larangan',
			heading: 'Yang tidak boleh dilakukan',
			paras: [],
			items: [
				'Mencoba masuk ke akun atau bagian yang bukan hak Anda.',
				'Mengganggu situs, misalnya dengan permintaan berlebihan atau program otomatis.',
				'Mengaku sebagai Himatif Encoder atau memakai lambangnya tanpa izin.',
			],
			links: [],
		},
		{
			id: 'batas',
			heading: 'Batas tanggung jawab',
			paras: [
				'Situs ini dikelola mahasiswa. Kami berusaha menjaganya tetap berjalan dan isinya benar, tetapi tidak bisa menjamin situs selalu tersedia atau bebas dari kesalahan. Tautan ke situs lain mengikuti aturan pemiliknya masing-masing.',
				'Situs komunitas di bawah himatif-encoder.com diisi pengurus komunitas yang bersangkutan.',
			],
			links: [],
		},
		{
			id: 'perubahan',
			heading: 'Perubahan dan kontak',
			paras: ['Ketentuan ini bisa berubah. Tanggal di bagian atas menunjukkan pembaruan terakhir. Ketentuan ini mengikuti hukum Indonesia. Bila ada masalah, hubungi kami dulu supaya bisa diselesaikan baik-baik.'],
			links: [MAIL],
		},
	],
};

export const LEGAL_PAGES = [PRIVACY_PAGE, TERMS_PAGE] as const;
