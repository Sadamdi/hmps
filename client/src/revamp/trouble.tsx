import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { Button } from '@/components/ui/button';
import { softNavigate } from '@/lib/page-transitions';
import { useTenant } from '@/lib/tenant-context';
import { useEffect, type ReactNode } from 'react';
import { Link } from 'wouter';
import { CampusPiece } from './campus';
import encoPuzzled from './mascot/still-puzzled.webp';
import { SearchButton } from './search-button';
import { useUiConfig } from './use-ui-config';

/** Enco dan gedung kampus di atas pesan singkat; dipakai saat alamat salah atau halaman tidak tersedia. */
function TroubleScene({ title, text, children }: { title: string; text: string; children: ReactNode }) {
	const { config } = useUiConfig();
	return (
		<div className="ui-trouble">
			<div aria-hidden className="ui-trouble-art">
				{config.decor.campusHeadings ? <CampusPiece name="saintek" /> : null}
				{config.mascot.enabled ? <img src={encoPuzzled} alt="" width={265} height={420} draggable={false} className="ui-trouble-enco" /> : null}
			</div>
			<h1 className="text-[28px] font-bold leading-tight sm:text-4xl">{title}</h1>
			<p className="mt-2 max-w-md text-[15px] leading-6 text-muted-foreground">{text}</p>
			<div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
		</div>
	);
}

export function NotFoundScene({ community }: { community?: boolean }) {
	const { basePath, isTenant } = useTenant();
	useEffect(() => {
		const before = document.title;
		document.title = 'Halaman tidak ditemukan';
		return () => {
			document.title = before;
		};
	}, []);
	return (
		<div className="flex min-h-screen flex-col">
			<Navbar activeSection="" scrollToSection={(id) => softNavigate(`${basePath}/#${id}`)} />
			<main className="flex flex-1 items-center justify-center px-4 py-12">
				<TroubleScene
					title="Halaman ini tidak ada"
					text={community ? 'Alamatnya mungkin salah ketik, atau komunitasnya belum terdaftar.' : 'Alamatnya mungkin berubah atau salah ketik. Cari dari sini atau kembali ke beranda.'}>
					<Button asChild className="ui-press h-11 rounded-[10px] px-5">
						<Link href="/">{isTenant ? 'Ke beranda komunitas' : 'Ke beranda'}</Link>
					</Button>
					{community ? (
						<Button asChild variant="outline" className="ui-press h-11 rounded-[10px] px-5">
							<Link href="/communities">Lihat daftar komunitas</Link>
						</Button>
					) : (
						<SearchButton labelled />
					)}
				</TroubleScene>
			</main>
			<Footer />
		</div>
	);
}
