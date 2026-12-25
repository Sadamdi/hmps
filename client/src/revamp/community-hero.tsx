import { Button } from '@/components/ui/button';
import { Link } from 'wouter';
import { CampusPiece } from './campus';
import { useUiConfig } from './use-ui-config';

/** Kepala beranda komunitas yang belum punya foto: nama, keterangan, dan logonya sendiri. */
export function CommunityHero({ name, tagline, description, logoUrl }: { name?: string; tagline?: string; description?: string; logoUrl?: string }) {
	const { config } = useUiConfig();
	const text = tagline || description;
	return (
		<section id="home" className="ui-community-hero">
			<div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pb-14 pt-28 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:px-8 lg:pb-20 lg:pt-36">
				<div>
					<h1 className="text-4xl font-bold leading-tight text-foreground sm:text-5xl lg:text-6xl">{name || 'Komunitas'}</h1>
					{text ? <p className="mt-4 max-w-xl text-lg leading-8 text-muted-foreground">{text}</p> : null}
					<div className="mt-7 flex flex-wrap gap-2">
						<Button asChild className="ui-press h-12 rounded-[10px] px-6">
							<Link href="/profil">Tentang Kami</Link>
						</Button>
						<Button asChild variant="outline" className="ui-press h-12 rounded-[10px] px-6">
							<Link href="/berita">Lihat Berita</Link>
						</Button>
					</div>
				</div>
				{logoUrl ? (
					<img src={logoUrl} alt="" width={320} height={320} className="mx-auto h-auto max-h-80 w-56 object-contain lg:w-80" />
				) : config.decor.campusHeadings ? (
					<CampusPiece name="rektorat" />
				) : null}
			</div>
		</section>
	);
}
