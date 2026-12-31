import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ArrowRight } from 'lucide-react';
import type { MouseEvent } from 'react';
import { Link } from 'wouter';

/**
 * Aturan yang sama untuk toko, karya, berita, dan galeri di beranda:
 * HP 2 kolom, 4 kartu lalu 8; PC 3 kolom, 6 kartu lalu 12. Selebihnya di halaman masing-masing.
 */
export const HOME_CARDS = 6;
export const HOME_CARDS_MORE = 12;
/** Batas HP. Angkanya sama dengan kelas di homeLimitClass. */
export const PHONE_CARDS = 4;

/** Kelebihan kartu di HP disembunyikan lewat CSS, supaya halaman tidak bergeser setelah dimuat. */
export const homeLimitClass = (expanded = false) => (expanded ? 'max-md:[&>:nth-child(n+9)]:hidden' : 'max-md:[&>:nth-child(n+5)]:hidden');
export const homeGridClass = (expanded = false) => cn('grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3', homeLimitClass(expanded));

/** Tombol di bawah tiap bagian beranda: tampilkan lebih banyak di tempat, atau buka halaman lengkapnya. */
export function HomeMore({
	total,
	first = HOME_CARDS,
	phoneFirst = PHONE_CARDS,
	expanded,
	onToggle,
	allHref,
	allLabel,
}: {
	/** Banyaknya isi yang sudah termuat */
	total: number;
	first?: number;
	phoneFirst?: number;
	expanded: boolean;
	onToggle: () => void;
	allHref: string;
	allLabel: string;
}) {
	const toggle = (e: MouseEvent<HTMLElement>) => {
		const section = e.currentTarget.closest('section');
		onToggle();
		// Setelah diringkas, pembaca kembali ke awal bagian itu, bukan terlempar ke bagian di bawahnya
		if (expanded && section && section.getBoundingClientRect().top < 0) requestAnimationFrame(() => section.scrollIntoView({ block: 'start' }));
	};
	return (
		<div className="mt-8 flex flex-col items-center justify-center gap-3 sm:mt-10 sm:flex-row">
			{total > phoneFirst ? (
				<Button type="button" variant="outline" onClick={toggle} aria-expanded={expanded} className={cn('min-h-11 px-6', total <= first && 'md:hidden')}>
					{expanded ? 'Tampilkan lebih sedikit' : 'Lihat lebih banyak'}
				</Button>
			) : null}
			<Button asChild className="min-h-11 px-6">
				<Link href={allHref}>
					{allLabel} <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
				</Link>
			</Button>
		</div>
	);
}
