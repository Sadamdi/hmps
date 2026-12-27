/** Kalimat per halaman; kunci = topik yang dikirim lewat kabari('halaman', topik). */
export type EncoMessages = Record<string, string[]>;

export type EncoEvent =
	| 'halaman' | 'sandi' | 'isi' | 'salah' | 'berhasil' | 'keranjang' | 'memuat' | 'kosong' | 'hapus' | 'tunjuk'
	| 'mencari' | 'menulis' | 'salin' | 'malam' | 'siang' | 'luring' | 'daring' | 'kembali' | 'bawah';

/** Satu langkah adegan: pose, benda yang dipegang, dan lamanya. */
export interface EncoStep {
	pose: string;
	benda?: string;
	t: number;
	hadap?: number;
	ucap?: string;
	bit?: [string, string, number];
	kilat?: 1;
}
export interface EncoScene {
	gaya: 'stay' | 'walk' | 'slide' | 'moonwalk';
	langkah: EncoStep[];
}

/** Kabar yang disampaikan sekali per kunjungan, dengan papan tulisan atau megafon. */
export interface EncoNews {
	id: string;
	teks: string;
	/** Tulisan di papan: baris besar dan keterangan. Tanpa ini Enco memakai megafon. */
	papan?: [string, string];
	href?: string;
	tombol?: string;
}

export class OtakEnco {
	static buat(options: {
		alamat: { model: string; logo: string; punggung: string; benda: string };
		/** Tinggi badan dalam piksel */
		tinggi: number;
		kata: EncoMessages;
		akar?: HTMLElement;
	}): Promise<OtakEnco>;
	/** Tinggi bilah atas yang tidak boleh diinjak */
	atas: number;
	/** Dipanggil saat pengunjung menekan Enco; n = tekanan ke berapa secara beruntun */
	saatSentuh?: (n: number) => void;
	/** Dipanggil saat Enco ditekan; mengembalikan true bila sudah ditangani (chat dibuka) */
	saatKlik?: () => boolean;
	/** Apakah Enco sedang bisa ditekan, atau tertutup tulisan dan tombol */
	saatBisa?: (reachable: boolean) => void;
	bisa?: boolean;
	kata: EncoMessages;
	/** Kelompok kegiatan yang boleh dilakukan sendiri; null = semua */
	boleh: string[] | null;
	semangat: 'calm' | 'normal' | 'lively';
	kabarBaru: EncoNews[];
	/** Dipanggil saat satu kabar mulai disampaikan */
	saatKabar?: (news: EncoNews) => void;
	/** Tidak naik ke kartu */
	hanyaLantai: boolean;
	/** Menetap di pojok kanan bawah */
	pojok: boolean;
	batasKanan: number | null;
	kePojok(): void;
	/** Menetap di satu titik layar; x dan y pecahan 0 sampai 1 dari ukuran layar */
	taruhDi(spot: { x: number; y: number }): void;
	/** Dipanggil setelah pengunjung memindahkannya; null = kembali bebas berjalan */
	saatPindah?: (spot: { x: number; y: number } | null) => void;
	/** Mesin adegan untuk halaman yang sedang dibuka */
	adegan: (() => EncoScene | null) | null;
	mainkan(scene: EncoScene): Promise<void>;
	tanggapi(steps: EncoStep[]): void;
	/** Membuka tautan dari tombol di balon kata */
	buka: ((href: string) => void) | null;
	tBiasa: number;
	besar(height: number): void;
	/** Topi hari besar; kosong = tanpa topi */
	topi(name: string): void;
	piksel(on: boolean): void;
	atur(mode: 'bebas' | 'diam' | 'sembunyi'): void;
	jatuhkan(): void;
	/** Pindah ke tempat nangkring: '' berdiri di tepi atas, 'gantung' terbalik di tepi bawah, 'intip' dari balik elemen */
	nangkring(kind: '' | 'gantung' | 'intip'): boolean;
	ucap(text: string, ms?: number): void;
	ajak(text: string, choices: [label: string, action: () => void][]): void;
	kabari(event: EncoEvent, detail?: string | Element): void;
	selesai(event: EncoEvent): void;
	hancur(): void;
}
