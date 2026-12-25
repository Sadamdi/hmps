/** Kalimat per halaman; kunci = topik yang dikirim lewat kabari('halaman', topik). */
export type EncoMessages = Record<string, string[]>;

export type EncoEvent = 'halaman' | 'sandi' | 'isi' | 'salah' | 'berhasil' | 'keranjang' | 'memuat' | 'kosong' | 'hapus' | 'tunjuk';

export class OtakEnco {
	static buat(options: {
		alamat: { model: string; logo: string; punggung: string };
		/** Tinggi badan dalam piksel */
		tinggi: number;
		kata: EncoMessages;
		akar?: HTMLElement;
	}): Promise<OtakEnco>;
	/** Tinggi bilah atas yang tidak boleh diinjak */
	atas: number;
	/** Dipanggil saat pengunjung menekan Enco; n = tekanan ke berapa secara beruntun */
	saatSentuh?: (n: number) => void;
	kata: EncoMessages;
	tBiasa: number;
	besar(height: number): void;
	piksel(on: boolean): void;
	atur(mode: 'bebas' | 'diam' | 'sembunyi'): void;
	jatuhkan(): void;
	ucap(text: string, ms?: number): void;
	ajak(text: string, choices: [label: string, action: () => void][]): void;
	kabari(event: EncoEvent, detail?: string | Element): void;
	selesai(event: EncoEvent): void;
	hancur(): void;
}
