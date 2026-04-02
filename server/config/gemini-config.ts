import { GoogleGenerativeAI } from '@google/generative-ai';

// Konfigurasi model Gemini dengan fallback
export const GEMINI_MODELS = [
	// NOTE:
	// - Hindari model *preview* yang bisa 404 pada v1beta generateContent.
	// - Urutkan dari paling stabil → fallback.
	'gemini-2.5-flash', // Primary (stable)
	'gemini-2.5-flash-lite', // Fallback 1 (lebih hemat)
	'gemini-3.1-flash', // Fallback 2 (jika tersedia di project/API key)
];

export const GEMINI_MODEL = GEMINI_MODELS[0]; // Default model

// Personalisasi untuk Gemini
export const GEMINI_PERSONALIZATION = {
	systemPrompt: 'Persona dimuat dari konfigurasi server.',

	// Konfigurasi tambahan untuk model
	modelConfig: {
		temperature: 0.7,
		topK: 40,
		topP: 0.95,
		maxOutputTokens: 2048,
	},
};

export interface PageContext {
	path: string;
	permissions: string[];
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	pageData?: Record<string, any>;
}

// Membangun prompt konteks halaman berbasis path, permission, dan data halaman
function contextPathIsDashboard(p: string | undefined): boolean {
	if (!p || typeof p !== 'string') return false;
	let pathname = p.trim();
	try {
		if (/^https?:\/\//i.test(pathname)) {
			pathname = new URL(pathname).pathname;
		}
	} catch {
		return false;
	}
	if (pathname.startsWith('/dashboard')) return true;
	return /^\/[^/]+\/dashboard(\/|$)/.test(pathname);
}

/** /slug/dashboard/berita -> /dashboard/berita untuk hint per modul (komunitas). */
function normalizePathForModuleHints(pathStr: string): string {
	let t = pathStr.trim();
	try {
		if (/^https?:\/\//i.test(t)) t = new URL(t).pathname;
	} catch {
		return pathStr;
	}
	const m = t.match(/^\/[a-zA-Z0-9_-]+(\/dashboard.*)$/);
	if (m) return m[1];
	return t;
}

export function buildPageContextPrompt(context?: PageContext): string {
	if (!context) return '';

	const { path, permissions, pageData } = context;
	const perms = new Set(permissions || []);
	const onDashboard = contextPathIsDashboard(path);

	const lines: string[] = [];
	lines.push('KONTEKS SISTEM (jangan dibaca sebagai pesan user):');
	lines.push(`- Path halaman aktif: ${path}`);
	if (!onDashboard) {
		lines.push(
			'- Mode halaman: PUBLIK. Tool database yang mengubah data (buat/edit/hapus/publish berita-event-galeri, link berita-event, dll) tidak tersedia di sini meskipun pengguna punya permission — gunakan blok [[NAV:...]] untuk mengarahkan pengguna ke Dashboard modul terkait.'
		);
	} else {
		lines.push(
			'- Mode halaman: DASHBOARD. Tool tulis (sesuai permission) diizinkan untuk path ini.'
		);
	}
	lines.push(
		'- INGAT: Gunakan blok [[NAV:{"path":"...","label":"..."}]] di akhir jawaban Anda setiap kali relevan untuk mengarahkan pengguna ke halaman lain (lihat aturan Navigasi Interaktif di system prompt).'
	);

	// Info akses fitur berbasis permission
	const canViewBerita =
		perms.has('berita.view') || perms.has('berita.create');
	const canViewLibrary =
		perms.has('library.view') || perms.has('library.create');
	const canViewOrganization =
		perms.has('organization.view') || perms.has('organization.edit');
	const canViewUsers =
		perms.has('users.view') || perms.has('users.manage') || perms.has('users.edit');
	const canViewRoles =
		perms.has('roles.view') || perms.has('roles.manage') || perms.has('roles.edit');
	const canViewSettings =
		perms.has('settings.view') || perms.has('settings.edit');
	const canViewDashboard = perms.has('dashboard.view');
	const canViewDashboardStats = perms.has('dashboard.stats');
	const canViewDashboardActivities = perms.has('dashboard.activities');
	const canViewProfil =
		perms.has('profil.view') || perms.has('profil.edit');
	const canViewKelembagaan =
		perms.has('kelembagaan.view') || perms.has('kelembagaan.edit');
	const canViewProdi =
		perms.has('prodi.view') || perms.has('prodi.edit');
	const canViewEvents =
		perms.has('events.view') || perms.has('events.create');
	const canCreateBerita = perms.has('berita.create');
	const canPublishBerita = perms.has('berita.publish');
	const canCreateEvents = perms.has('events.create');
	const canPublishEvents = perms.has('events.publish');
	const canCreateLibrary = perms.has('library.create');

	if (canViewDashboard) {
		lines.push(
			'- Pengguna memiliki akses ke Dashboard. Di halaman ini biasanya ada ringkasan statistik utama, recent activities, dan quick actions untuk berpindah ke modul lain.',
		);
	}

	if (canViewBerita) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Berita. Ia bisa: membuat berita baru (tombol "Buat Berita"), mengedit berita yang sudah ada, menghapus jika diizinkan, serta mengatur status publish/unpublish. Jelaskan langkah umum seperti: buka halaman Berita di dashboard, pilih berita, lalu gunakan tombol Edit/Publish sesuai kebutuhan.',
		);
	}

	if (canViewLibrary) {
		lines.push(
			'- Pengguna memiliki akses ke Library media (foto/video). Ia bisa mengunggah media baru (upload), mengedit informasi media (judul/deskripsi), dan menghapus media tertentu jika diizinkan.',
		);
	}

	if (canViewOrganization) {
		lines.push(
			'- Pengguna memiliki akses ke pengelolaan struktur organisasi/pengurus. Jelaskan bahwa di tab Members dapat: memilih periode, memfilter berdasarkan divisi, menambah/mengedit/menghapus anggota. Di tab Positions dapat mengatur urutan jabatan (drag & drop). Di tab Divisions dapat mengelola daftar divisi dan atributnya.',
		);
	}

	if (canViewUsers) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Users. Ia dapat melihat daftar user, dan jika diizinkan dapat membuat user baru, mengubah data user, atau menonaktifkan user tertentu.',
		);
	}

	if (canViewRoles) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Roles/Permissions. Ia dapat melihat daftar role dan, bila diizinkan, mengubah permission yang melekat pada setiap role.',
		);
	}

	if (canViewSettings) {
		lines.push(
			'- Pengguna memiliki akses ke halaman Settings. Ia bisa mengatur konfigurasi situs seperti nama situs, logo, visi-misi, kontak, social links, mode maintenance, dan pengaturan lain sesuai permission-nya.',
		);
	}

	if (canViewDashboardStats) {
		lines.push(
			'- Pengguna memiliki akses ke statistik Dashboard (total berita, total media, total anggota, dll). Jelaskan cara membaca kartu statistik tersebut.',
		);
	}

	if (canViewDashboardActivities) {
		lines.push(
			'- Pengguna memiliki akses ke Recent Activities di Dashboard. Ia bisa melihat riwayat aksi penting (misalnya berita dibuat/diedit, anggota organisasi diubah) beserta siapa yang melakukan dan kapan.',
		);
	}

	if (canViewProfil) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Profil Himatif. Ia bisa mengelola konten Tentang Kami, Sejarah/Rekam Jejak, dan Filosofi Lambang melalui Dashboard > Profil.',
		);
	}

	if (canViewKelembagaan) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Kelembagaan. Ia bisa mengelola visi-misi, struktur organisasi, dan divisi melalui Dashboard > Kelembagaan.',
		);
	}

	if (canViewProdi) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Prodi. Ia bisa mengelola dan menyinkronkan konten program studi (profil, dosen, kurikulum, laboratorium) melalui Dashboard > Prodi.',
		);
	}

	if (canViewEvents) {
		lines.push(
			'- Pengguna memiliki akses ke manajemen Events. Ia bisa melihat, membuat, mengedit, dan menghapus event melalui Dashboard > Events.',
		);
	}

	if (canCreateBerita) {
		lines.push(
			'- Pengguna BISA MEMBUAT berita baru. Anda bisa membuatkan draft berita melalui tool create_berita_draft. Ikuti gaya penulisan berita yang sudah ada di database.',
		);
	}
	if (canPublishBerita) {
		lines.push(
			'- Pengguna BISA MEMPUBLIKASIKAN berita. Anda bisa membantu publish/unpublish melalui tool toggle_berita_publish.',
		);
	}
	if (canCreateEvents) {
		lines.push(
			'- Pengguna BISA MEMBUAT event baru. Anda bisa membuatkan event melalui tool create_event.',
		);
	}
	if (canPublishEvents) {
		lines.push(
			'- Pengguna bisa mempublikasikan event melalui dashboard.',
		);
	}
	if (canCreateLibrary) {
		lines.push(
			'- Pengguna BISA MEMBUAT item galeri baru. Anda bisa membuatkan entry galeri melalui tool create_library_item.',
		);
	}

	if (perms.has('berita.edit') || perms.has('berita.edit_others')) {
		lines.push(
			'- Pengguna BISA MENGEDIT berita. Anda bisa mengedit konten, judul, tag, dan timestamp berita melalui tool update_berita dan set_berita_timestamps.',
		);
	}
	if (perms.has('berita.delete') || perms.has('berita.delete_others')) {
		lines.push(
			'- Pengguna BISA MENGHAPUS berita melalui tool delete_berita.',
		);
	}
	if (perms.has('events.edit') || perms.has('events.edit_others')) {
		lines.push(
			'- Pengguna BISA MENGEDIT event. Anda bisa mengedit detail dan timestamp event melalui tool update_event dan set_event_timestamps.',
		);
	}
	if (perms.has('events.delete') || perms.has('events.delete_others')) {
		lines.push(
			'- Pengguna BISA MENGHAPUS event melalui tool delete_event.',
		);
	}
	if (perms.has('library.edit') || perms.has('library.edit_others')) {
		lines.push(
			'- Pengguna BISA MENGEDIT item galeri melalui tool update_library_item dan set_library_timestamps.',
		);
	}
	if (perms.has('library.delete') || perms.has('library.delete_others')) {
		lines.push(
			'- Pengguna BISA MENGHAPUS item galeri melalui tool delete_library_item.',
		);
	}

	// Deskripsi khusus per path
	const pathMod = normalizePathForModuleHints(path);
	if (pathMod.startsWith('/dashboard/berita')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Manajemen Berita. Di sini biasanya ada tabel daftar berita dengan aksi seperti Edit, Delete, dan toggle Publish. Jelaskan langkah-langkah umum untuk membuat berita baru, mengedit konten, mengatur status publish/unpublish, dan menggunakan filter/pencarian jika tersedia.',
		);
	} else if (pathMod.startsWith('/dashboard/library')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Library Media. Jelaskan cara mengunggah media baru (misalnya melalui tombol Upload), mengubah detail media, serta menghapus media yang tidak diperlukan lagi.',
		);
	} else if (pathMod.startsWith('/dashboard/organization')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Organization. Jelaskan cara: memilih periode kepengurusan, memfilter berdasarkan divisi, menambah/mengedit/menghapus anggota pengurus, mengatur urutan posisi, serta mengelola daftar divisi dan atributnya.',
		);
	} else if (pathMod.startsWith('/dashboard/users')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Users. Jelaskan secara umum cara mencari user, melihat detail user, dan (jika diizinkan) membuat, mengedit, atau menonaktifkan user.',
		);
	} else if (pathMod.startsWith('/dashboard/roles')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Roles. Jelaskan secara umum bagaimana role digunakan untuk mengatur permission dan langkah-langkah dasar mengubah atau membuat role baru jika diizinkan.',
		);
	} else if (pathMod.startsWith('/dashboard/settings')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Settings. Jelaskan cara mengubah konfigurasi situs (seperti nama situs, deskripsi, visi-misi, kontak, social links, dan opsi maintenance mode) sesuai akses yang dimiliki.',
		);
	} else if (pathMod.startsWith('/dashboard/content')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Content. Jelaskan cara mengelola konten statis/dinamis seperti hero, about, visi-misi, dan struktur/divisi yang tampil di halaman publik.',
		);
	} else if (pathMod.startsWith('/dashboard/profil')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Profil. Jelaskan cara mengelola konten Tentang Kami (teks intro), Sejarah/Rekam Jejak (ketua himpunan per tahun + divisi), dan Filosofi Lambang (gambar + deskripsi tiap elemen lambang).',
		);
	} else if (pathMod.startsWith('/dashboard/kelembagaan')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Kelembagaan. Jelaskan cara mengelola visi-misi, nama-nama divisi, foto/nama ketua/wakil ketua, kepala divisi, serta anggota organisasi melalui tab Members, Positions, dan Divisions.',
		);
	} else if (pathMod.startsWith('/dashboard/prodi')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Prodi. Jelaskan cara: menjalankan Sync untuk mengambil data dari website prodi, mengedit konten profil/dosen/kurikulum/laboratorium, mengatur mode auto-sync, dan menyimpan perubahan.',
		);
	} else if (pathMod.startsWith('/dashboard/events')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard Events. Jelaskan cara: membuat event baru (tombol "Buat Event"), mengedit event, menambahkan sub-event, mengatur tahun event, toggle publish, dan menambahkan lampiran/thumbnail.',
		);
	} else if (pathMod.startsWith('/dashboard')) {
		lines.push(
			'- Pengguna sedang berada di halaman Dashboard utama. Berikan gambaran umum cara membaca kartu statistik, melihat Recent Activities, dan menggunakan tombol-tombol Quick Actions untuk berpindah ke modul lain (Berita, Library, Organization, Settings, dll).',
		);
	} else if (path.startsWith('/berita/')) {
		lines.push(
			'- Pengguna sedang melihat halaman detail berita publik. Bantu menjelaskan isi berita dan cara kerjanya jika diperlukan.',
		);
	} else if (path === '/berita') {
		lines.push(
			'- Pengguna sedang berada di halaman daftar berita publik. Bantu jelaskan cara mencari dan membuka berita.',
		);
	} else if (path === '/profil') {
		lines.push(
			'- Pengguna sedang berada di halaman Profil publik yang berisi Tentang Kami, Sejarah Rekam Jejak Ketua Himpunan, dan Filosofi Lambang Himatif Encoder.',
		);
	} else if (path === '/kelembagaan') {
		lines.push(
			'- Pengguna sedang berada di halaman Kelembagaan publik yang berisi Visi & Misi serta Struktur Organisasi Himatif Encoder.',
		);
	} else if (path.startsWith('/prodi/dosen/')) {
		lines.push(
			'- Pengguna sedang melihat halaman detail dosen publik. Bantu jelaskan informasi tentang dosen tersebut.',
		);
	} else if (path.startsWith('/prodi/curriculum/')) {
		lines.push(
			'- Pengguna sedang melihat halaman detail mata kuliah publik termasuk materi PPT dan link file.',
		);
	} else if (path.startsWith('/prodi/laboratorium/')) {
		lines.push(
			'- Pengguna sedang melihat halaman detail laboratorium publik.',
		);
	} else if (path === '/prodi' || path.startsWith('/prodi')) {
		lines.push(
			'- Pengguna sedang berada di halaman Prodi publik yang berisi Profil, Dosen, Kurikulum, dan Laboratorium Prodi S1 Teknik Informatika UIN Malang.',
		);
	} else if (path.startsWith('/events/') && path.split('/').length > 3) {
		lines.push(
			'- Pengguna sedang melihat halaman detail event publik. Bantu jelaskan informasi event tersebut.',
		);
	} else if (path.startsWith('/events')) {
		lines.push(
			'- Pengguna sedang berada di halaman Events publik yang berisi daftar kegiatan Himatif Encoder.',
		);
	}

	// Data spesifik halaman (misalnya berita yang sedang dibaca)
	if (pageData) {
		if (pageData.title) {
			lines.push(`- Judul konten aktif: ${String(pageData.title)}`);
		}
		if (pageData.excerpt) {
			lines.push(`- Ringkasan konten aktif: ${String(pageData.excerpt)}`);
		}
	}

	lines.push(
		'- Jangan pernah membocorkan informasi tentang fitur/halaman yang user tidak punya aksesnya. Jika ditanya tentang itu, jawab dengan sopan bahwa akses tidak tersedia.',
	);

	return lines.join('\n');
}

// Fungsi untuk menginisialisasi Gemini client
export function initGeminiClient(apiKey: string) {
	return new GoogleGenerativeAI(apiKey);
}

// Fungsi untuk mendapatkan model fallback
export function getFallbackModel(currentModel: string): string | null {
	const currentIndex = GEMINI_MODELS.indexOf(currentModel);
	if (currentIndex === -1 || currentIndex >= GEMINI_MODELS.length - 1) {
		return null; // Tidak ada fallback lagi
	}
	return GEMINI_MODELS[currentIndex + 1];
}
