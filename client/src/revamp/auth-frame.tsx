import { PageBreadcrumb, type BreadcrumbItem } from '@/components/public/page-breadcrumb';
import { usePublicBrand } from '@/hooks/use-public-brand';
import { cn } from '@/lib/utils';
import { useState, type FocusEvent, type ReactNode } from 'react';
import { CampusPiece } from './campus';
import encoCheer from './mascot/still-cheer.webp';
import encoHide from './mascot/still-hide.webp';
import encoPuzzled from './mascot/still-puzzled.webp';
import encoHello from './mascot/still.webp';
import { useUiConfig } from './use-ui-config';

const MOOD = {
	hello: { src: encoHello, width: 265, height: 420 },
	hide: { src: encoHide, width: 261, height: 428 },
	puzzled: { src: encoPuzzled, width: 257, height: 438 },
	cheer: { src: encoCheer, width: 300, height: 448 },
};

/**
 * Bingkai halaman masuk dan daftar: Enco dan gedung kampus di samping formulir.
 * Enco menutup muka selama kolom password dipakai dan bingung saat isian ditolak.
 */
export function AuthFrame({
	heading,
	failed = false,
	done = false,
	full = false,
	strip = false,
	crumbs,
	children,
}: {
	heading: string;
	failed?: boolean;
	done?: boolean;
	/** Halaman tanpa header situs: isi seluruh layar dan tampilkan logo sebagai jalan pulang. */
	full?: boolean;
	/** Formulir panjang: gambar menjadi pita di atas supaya kolom isian lebar. */
	strip?: boolean;
	/** Jejak halaman di atas formulir, untuk halaman tanpa header situs. */
	crumbs?: BreadcrumbItem[];
	children: ReactNode;
}) {
	const { config } = useUiConfig();
	const { siteName, logoUrl, basePath } = usePublicBrand();
	const [secret, setSecret] = useState(false);
	const mood = MOOD[done ? 'cheer' : secret ? 'hide' : failed ? 'puzzled' : 'hello'];
	const showEnco = config.mascot.enabled;

	const onFocus = (e: FocusEvent) => {
		const field = e.target;
		if (field instanceof HTMLInputElement) setSecret(field.type === 'password' || field.autocomplete.includes('password'));
	};

	return (
		<div className={cn('ui-auth', full && 'is-full', strip && 'is-strip')}>
			<div className="ui-auth-card" onFocus={onFocus} onBlur={() => setSecret(false)}>
				<div className="ui-auth-art">
					<div className="ui-auth-pane">
					{full ? (
						<a href={basePath || '/'} className="ui-auth-home">
							{logoUrl ? <img src={logoUrl} alt="" width={32} height={32} /> : null}
							<span>{siteName}</span>
						</a>
					) : null}
					<p className="ui-auth-heading" aria-hidden="true">
						{done ? 'Berhasil!' : secret && showEnco ? 'Enco tidak mengintip' : failed ? 'Hmm, belum cocok' : heading}
					</p>
					<div className="ui-auth-scene" aria-hidden="true">
						{config.decor.campusHeadings ? <CampusPiece name="saintek" /> : null}
						{showEnco ? <img {...mood} alt="" draggable={false} className="ui-auth-enco" /> : null}
					</div>
					</div>
				</div>
				<div className="ui-auth-body">
					{crumbs ? <PageBreadcrumb className="mb-5" items={[{ label: 'Beranda', href: '/' }, ...crumbs]} /> : null}
					{children}
				</div>
			</div>
		</div>
	);
}

export function AuthTitle({ title, text }: { title: ReactNode; text?: ReactNode }) {
	return (
		<header className="mb-6">
			<h1 className="text-[26px] font-bold leading-tight text-foreground">{title}</h1>
			{text ? <p className="mt-1.5 text-[15px] leading-6 text-muted-foreground">{text}</p> : null}
		</header>
	);
}
