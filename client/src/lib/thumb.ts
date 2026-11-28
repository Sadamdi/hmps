/** Alamat versi kecil untuk gambar lokal (lihat server/services/thumbnails.ts). URL lain dikembalikan apa adanya. */
export type ThumbWidth = 320 | 640 | 960 | 1280 | 1920;

const LOCAL = /^(?:https:\/\/(?:www\.)?himatif-encoder\.com)?(\/(?:uploads|attached_assets)\/[^?#]+\.(?:jpe?g|png|webp))(\?[^#]*)?$/i;

export function thumb<T extends string | null | undefined>(src: T, width: ThumbWidth): T {
	if (!src) return src;
	const m = LOCAL.exec(src);
	return (m ? `/thumb/${width}${m[1]}${m[2] || ''}` : src) as T;
}

/** Bila versi kecil gagal dimuat (batas server, format tak didukung), pakai berkas asli — sekali saja. */
export function initThumbFallback() {
	if (typeof document === 'undefined') return;
	document.addEventListener(
		'error',
		(e) => {
			const img = e.target;
			if (!(img instanceof HTMLImageElement) || !/\/thumb\/\d+\//.test(img.src)) return;
			// Hentikan penanganan error komponen: gambar masih punya cadangan
			e.stopImmediatePropagation();
			img.removeAttribute('srcset');
			img.src = img.src.replace(/\/thumb\/\d+(?=\/)/, '');
		},
		true,
	);
}
