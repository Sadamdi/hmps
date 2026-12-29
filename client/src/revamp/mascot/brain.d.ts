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
	/** Tombol di balon kata: tulisan dan tujuannya */
	tombol?: [label: string, target: string | Element];
	bitUlang?: [string, string, number];
	bit?: [string, string, number];
	kilat?: 1;
	/** Mata dan kepalanya mengarah ke elemen ini */
	lirik?: Element;
	/** Garis tepinya menyala sebentar */
	sorot?: Element;
	mundur?: 1;
	tidur?: 1;
}
export interface EncoScene {
	gaya: 'stay' | 'walk' | 'slide' | 'moonwalk';
	langkah: EncoStep[];
	/** Benda di halaman yang dituju: dinaiki bila muat, ditunjuk bila tidak */
	tuju?: Element;
	cara?: '' | 'gantung' | 'intip';
	/** Elemen yang ikut bergoyang bergantian */
	tari?: Element[];
	/** Tempat lain yang dicoba bila `tuju` tidak muat */
	calon?: Element[];
	/** Ciluk ba di balik `tuju` atau tempat lain yang muat; kalimatnya diminta setelah tempatnya pasti (undefined = menutup mata sendiri) */
	ciluk?: (at?: Element | 'floor') => { sembunyi?: string; tunggu?: string; ba?: string; sesudah?: string; ketahuan?: string };
}

/** cara: diketuk, ditahan, dilepas setelah ditahan, atau digosok kursor. beruntun: ketukan cepat ke berapa. */
export interface EncoTap {
	cara: 'ketuk' | 'tahan' | 'lepas' | 'gosok';
	bagian: 'head' | 'body' | 'feet';
	beruntun: number;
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
	/** Seperti mainkan, tetapi hanya bila ia sedang tidak sibuk. false bila dilewati. */
	kejutkan(scene: EncoScene): boolean;
	/** Dipergoki pengunjung (kursor atau jari mendekat) selagi bersembunyi */
	saatKetemu?: () => void;
	/** Membuka tautan dari tombol di balon kata */
	buka: ((href: string) => void) | null;
	tBiasa: number;
	x: number;
	y: number;
	/** Pengali tiap kelompok kegiatan, dari kepribadiannya (mind.ts) */
	sifat?: Partial<Record<string, number>>;
	/** Menemani di jendela chat: dipanggil tiap kali langkahnya habis, menggantikan kegiatan bebasnya */
	tamu: (() => EncoStep[]) | null;
	/** Melompat masuk ke elemen bulat (tombol, bingkai foto). false bila tidak bisa. */
	masuk(el: Element, ...then: EncoStep[]): boolean;
	/** Naik ke tepi atas elemen melayang; at = letak dari kiri, 0 sampai 1. false bila di atasnya tidak ada ruang. */
	naik(el: Element, at: number, ...then: EncoStep[]): boolean;
	/** Tinggi badan terbesar saat naik ke elemen melayang */
	tinggiNaik?: number;
	keluar(...then: EncoStep[]): void;
	diDalam(el?: Element): boolean;
	langsung(steps: EncoStep[]): void;
	/** Langkah berjalan di pijakannya sekarang; at = 0 sampai 1 */
	kePetak(at: number, extra?: Partial<EncoStep>): EncoStep;
	besar(height: number): void;
	/** Topi hari besar; kosong = tanpa topi */
	topi(name: string): void;
	piksel(on: boolean): void;
	atur(mode: 'bebas' | 'diam' | 'sembunyi'): void;
	jatuhkan(): void;
	/** Pindah ke tempat nangkring: '' berdiri di tepi atas, 'gantung' terbalik di tepi bawah, 'intip' dari balik elemen */
	nangkring(kind?: '' | 'gantung' | 'intip' | 'samping', el?: Element, ...then: EncoStep[]): boolean;
	ucap(text: string, ms?: number): void;
	/** Butir kecil di atas kepalanya: bentuk, warna, banyaknya */
	bit(name: string, color: string, count?: number): void;
	ajak(text: string, choices: [label: string, action: () => void][], step?: Partial<EncoStep>, options?: { lama?: number; setara?: boolean; jajar?: boolean; isian?: { contoh: string; kirim: (value: string) => void } }): void;
	/** Berdiri menghadap pengunjung lebih dulu, baru `start` dijalankan */
	sapa(start: () => void): void;
	/** Menggantikan yang sedang dilakukan dengan langkah ini; `panggil` = menjalankan sesuatu setelahnya */
	main(steps: EncoStep[], panggil?: () => void): void;
	/** Pindah menjauh, untuk kejar-kejaran */
	kabur(): void;
	/** Sedang berpijak di mana, menurut elemennya */
	pijakan(): 'floor' | 'cloud' | 'hang' | 'peek' | 'heading' | 'photo' | 'button' | 'field' | 'card';
	/** Disentuh. Bila diisi, menggantikan saatKlik. */
	saatMain?: (tap: EncoTap) => void;
	/** Tombol chat selalu tampil: Enco tidak menetap di atasnya */
	hormatiTombol: boolean;
	kabari(event: EncoEvent, detail?: string | Element): void;
	selesai(event: EncoEvent): void;
	hancur(): void;
}
