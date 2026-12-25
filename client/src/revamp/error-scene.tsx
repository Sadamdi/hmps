import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import encoPuzzled from './mascot/still-puzzled.webp';

const TEXT: Record<number, [title: string, text: string]> = {
	403: ['Akses ini ditolak', 'Permintaan dari perangkat ini diblokir untuk sementara. Hubungi pengurus bila ini keliru.'],
	404: ['Halaman ini tidak ada', 'Alamatnya mungkin berubah atau salah ketik.'],
	429: ['Terlalu banyak permintaan', 'Tunggu sebentar, lalu coba lagi.'],
	503: ['Server sedang penuh', 'Tunggu sebentar, lalu coba lagi.'],
};
const FALLBACK: [string, string] = ['Ada yang rusak di sisi kami', 'Coba muat ulang halaman ini. Kalau masih terjadi, kabari pengurus.'];
const OFFLINE: [string, string] = ['Enco menunggu sinyal', 'Halaman ini belum pernah dibuka di perangkat ini. Sambungkan internet, lalu coba lagi.'];

/** Halaman galat. Dipakai juga saat aplikasi rusak, jadi tidak bergantung pada data, tema, maupun router. */
export function ErrorScene({ code, retryAfter = 0, onRetry }: { code: number; retryAfter?: number; onRetry?: () => void }) {
	const [left, setLeft] = useState(Math.max(0, Math.ceil(retryAfter)));
	useEffect(() => {
		if (left <= 0) return;
		const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
		return () => window.clearTimeout(t);
	}, [left]);
	const [title, text] = navigator.onLine ? TEXT[code] ?? FALLBACK : OFFLINE;
	const button = 'ui-press inline-flex h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-sm font-semibold';
	return (
		<main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 text-center text-foreground">
			<img src={encoPuzzled} alt="" width={257} height={438} draggable={false} className="mb-6 h-44 w-auto" />
			<h1 className="text-[28px] font-bold leading-tight sm:text-4xl">{title}</h1>
			<p className="mt-2 max-w-md text-[15px] leading-6 text-muted-foreground">{text}</p>
			<div className="mt-6 flex flex-wrap justify-center gap-2">
				{onRetry && code !== 404 ? (
					<button type="button" onClick={onRetry} disabled={left > 0} className={`${button} bg-primary text-primary-foreground disabled:cursor-not-allowed disabled:opacity-70`}>
						<RefreshCw aria-hidden className="h-[18px] w-[18px]" />
						{left > 0 ? `Coba lagi dalam ${left} detik` : 'Muat ulang'}
					</button>
				) : null}
				<a href="/" className={`${button} border border-border bg-card text-foreground`}>
					Ke beranda
				</a>
			</div>
			<p className="mt-6 text-[13px] text-muted-foreground">Kode {code}</p>
		</main>
	);
}
