import { thumb, type ThumbWidth } from '@/lib/thumb';
import { useState, type ImgHTMLAttributes } from 'react';

interface Props extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> {
	src: string;
	/** Pola alamat versi pas dari server (`{w}` = lebar) untuk gambar dari luar situs */
	variants?: string;
	widths?: ThumbWidth[];
	/** Lebar tampil di layar; browser memilih berkas sesuai layar, jadi layar tajam tetap mendapat gambar tajam */
	sizes: string;
}

/** Gambar karya: versi seukuran layar bila ada, gambar asli bila versi itu gagal dibuat. */
export function KaryaImage({ src, variants, widths = [640, 960, 1280], sizes, alt = '', ...rest }: Props) {
	const [failed, setFailed] = useState('');
	const at = (w: ThumbWidth) => (variants ? variants.replace('{w}', String(w)) : thumb(src, w));
	const fitted = failed !== src && at(widths[0]) !== src;
	return (
		<img
			{...rest}
			alt={alt}
			sizes={fitted ? sizes : undefined}
			srcSet={fitted ? widths.map((w) => `${at(w)} ${w}w`).join(', ') : undefined}
			src={fitted ? at(widths[widths.length - 1]) : src}
			onError={fitted && variants ? () => setFailed(src) : undefined}
		/>
	);
}
