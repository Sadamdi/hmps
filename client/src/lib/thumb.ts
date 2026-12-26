/** Alamat versi kecil untuk gambar lokal (lihat server/services/thumbnails.ts). URL lain dikembalikan apa adanya. */
export type ThumbWidth = 320 | 640 | 960 | 1280 | 1920;

const LOCAL = /^(?:https:\/\/(?:www\.)?himatif-encoder\.com)?(\/(?:uploads|attached_assets)\/[^?#]+\.(?:jpe?g|png|webp))(\?[^#]*)?$/i;

export function thumb<T extends string | null | undefined>(src: T, width: ThumbWidth): T {
	if (!src) return src;
	const m = LOCAL.exec(src);
	return (m ? `/thumb/${width}${m[1]}${m[2] || ''}` : src) as T;
}

/** Orang yang sudah dipotong pas untuk ilustrasi pengurus: `cut` tinggi 440 piksel, `cut-s` tinggi 220 piksel. */
export function cutout(src: string, size: 'cut' | 'cut-s'): string {
	const m = LOCAL.exec(src);
	return m ? `/thumb/${size}${m[1]}${m[2] || ''}` : src;
}

/** Jeda coba ulang: pembatas server menolak sesaat bila banyak gambar diminta bersamaan. */
const RETRY_MS = [1500, 4000, 9000];

/** Versi kecil gagal dimuat → coba lagi beberapa kali; tetap gagal → pakai berkas asli. */
export function initThumbFallback() {
	if (typeof document === 'undefined') return;
	document.addEventListener(
		'error',
		(e) => {
			const img = e.target;
			if (!(img instanceof HTMLImageElement) || !/\/thumb\/(?:\d+|cut(?:-s)?)\//.test(img.src)) return;
			// Hentikan penanganan error komponen: gambar masih punya cadangan
			e.stopImmediatePropagation();
			img.removeAttribute('srcset');
			const tries = Number(img.dataset.thumbTries || 0);
			const failed = img.src.replace(/[?&]coba=\d+/, '');
			if (tries < RETRY_MS.length) {
				img.dataset.thumbTries = String(tries + 1);
				window.setTimeout(() => {
					// Komponen sudah mengganti gambarnya → biarkan
					if (img.src.replace(/[?&]coba=\d+/, '') !== failed) return;
					img.src = `${failed}${failed.includes('?') ? '&' : '?'}coba=${tries + 1}`;
				}, RETRY_MS[tries] + Math.random() * 600);
				return;
			}
			delete img.dataset.thumbTries;
			img.src = failed.replace(/\/thumb\/(?:\d+|cut(?:-s)?)(?=\/)/, '');
		},
		true,
	);
}
