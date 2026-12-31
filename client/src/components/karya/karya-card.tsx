import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Code2, Star } from 'lucide-react';
import { Link } from 'wouter';
import type { KaryaProjectCard as Card } from '@shared/karya';
import { karyaCategoriesOf, karyaCategoryLabel } from '@shared/karya';
import { karyaTagToneClass } from '@shared/karya-tags';
import { KARYA_PATHS } from '@/hooks/use-karya';
import { useTheme } from '@/lib/theme';
import { plainText } from '@/lib/plain-text';
import { KaryaImage } from './karya-image';
import { useUiConfig } from '@/revamp/use-ui-config';

/** URL sampul: sampul template otomatis mengikuti tema terang/gelap. */
export function useCoverUrl(url: string, generated?: boolean): string {
	const { theme } = useTheme();
	return generated && url ? `${url}${url.includes('?') ? '&' : '?'}theme=${theme === 'light' ? 'light' : 'dark'}` : url;
}

export function initialsOf(name: string): string {
	return (
		String(name || '')
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase())
			.join('') || 'TI'
	);
}

export function KaryaAvatar({ name, url, className }: { name: string; url?: string; className?: string }) {
	// Foto akun GitHub aslinya 460 piksel; cukup dua kali ukuran tampil terbesar
	const src = url && /^https:\/\/avatars\.githubusercontent\.com\//.test(url) && !/[?&]s=/.test(url) ? `${url}${url.includes('?') ? '&' : '?'}s=192` : url;
	return src ? (
		<img src={src} alt="" loading="lazy" className={cn('rounded-full object-cover bg-muted', className)} />
	) : (
		<span aria-hidden className={cn('rounded-full bg-primary/15 text-primary font-semibold inline-flex items-center justify-center', className)}>
			{initialsOf(name)}
		</span>
	);
}

export const categoryLabel = (id: string) => karyaCategoryLabel(id);

/** Kartu karya publik: sampul, label media, judul, ringkasan, tag, pembuat. */
export function KaryaCard({ item, className }: { item: Card; className?: string }) {
	const cover = useCoverUrl(item.coverUrl, item.coverGenerated);
	/** Gambar pratinjau repo (OG 2:1, berisi teks) jangan dipotong: tampilkan utuh di latar putih. */
	const isRepoOg = /opengraph\.githubassets\.com|gitlab\.com\/uploads|avatar/.test(cover);
	const cats = karyaCategoriesOf(item);
	const { isNew } = useUiConfig();
	if (isNew) {
		return (
			<Link href={KARYA_PATHS.project(item.slug)} className={cn('ui-photo-card group', className)}>
				<span className="ui-photo is-wide">
					{cover ? (
						<KaryaImage src={cover} variants={item.coverThumb} sizes="(min-width: 1024px) 420px, (min-width: 640px) 50vw, 94vw" loading="lazy" decoding="async" className={isRepoOg ? 'bg-white !object-contain' : item.coverGenerated ? 'object-left' : undefined} />
					) : (
						<span className="absolute inset-0 grid place-items-center text-muted-foreground">
							<Code2 className="h-10 w-10" aria-hidden />
						</span>
					)}
					{item.featured || item.asContributor ? (
						<span className="absolute left-2 top-2 flex gap-1.5">
							{item.featured ? <span className="ui-badge">Unggulan</span> : null}
							{item.asContributor ? <span className="ui-badge">Kontributor</span> : null}
						</span>
					) : null}
				</span>
				<h3 className="mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug text-foreground sm:text-[17px]">{item.title}</h3>
				{item.summary ? <span className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{plainText(item.summary)}</span> : null}
				<span className="mt-2 flex min-w-0 items-center gap-2 text-[13px] text-muted-foreground">
					<KaryaAvatar name={item.author.name} url={item.author.avatarUrl} className="h-6 w-6 shrink-0 text-xs" />
					<span className="truncate">
						{item.author.name}
						{item.author.angkatan ? `, ${item.author.angkatan}` : ''}
						{item.contributorAvatars?.length ? ` +${item.contributorAvatars.length}` : ''}
					</span>
				</span>
			</Link>
		);
	}
	return (
		<Link
			href={KARYA_PATHS.project(item.slug)}
			className={cn(
				'group flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm transition-all',
				'hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
				className,
			)}>
			<div className="relative aspect-[16/10] overflow-hidden bg-muted">
				{cover ? (
					<KaryaImage
						src={cover}
						variants={item.coverThumb}
						sizes="(min-width: 1024px) 420px, (min-width: 640px) 50vw, 94vw"
						loading="lazy"
						className={cn('h-full w-full transition-transform duration-300 group-hover:scale-[1.03]', isRepoOg ? 'object-contain bg-white px-2 pt-9 pb-8' : 'object-cover')}
					/>
				) : (
					<div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/15 via-background to-accent/15">
						<Code2 className="h-10 w-10 text-primary/60" aria-hidden />
					</div>
				)}
				<div className="absolute left-3 right-3 top-2.5 flex flex-wrap gap-1.5">
					{cats.map((c) => (
						<Badge key={c} variant="secondary" className="bg-slate-950/75 text-white backdrop-blur hover:bg-slate-950/75">
							{categoryLabel(c)}
						</Badge>
					))}
					{item.asContributor ? (
						<Badge className="bg-sky-500 text-white hover:bg-sky-500">Kontributor</Badge>
					) : null}
					{item.featured ? (
						<Badge className="bg-amber-400 text-slate-900 hover:bg-amber-400">
							<Star className="mr-1 h-3 w-3" aria-hidden /> Unggulan
						</Badge>
					) : null}
				</div>
				{item.mediaLabel ? (
					<span className="absolute bottom-2 left-3 rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-medium text-white">{item.mediaLabel}</span>
				) : null}
			</div>
			<div className="flex flex-1 flex-col gap-2 p-4">
				<h3 className="line-clamp-2 text-base font-semibold leading-snug group-hover:text-primary">{item.title}</h3>
				{item.summary ? <p className="line-clamp-2 text-sm text-muted-foreground">{item.summary}</p> : null}
				{item.tags.length ? (
					<div className="flex flex-wrap gap-1.5">
						{item.tags.slice(0, 4).map((t) => (
							<span key={t} className={cn('rounded-full px-2 py-0.5 text-xs', karyaTagToneClass(t))}>
								#{t}
							</span>
						))}
					</div>
				) : null}
				<div className="mt-auto flex items-center gap-2 border-t border-border/60 pt-3">
					<span className="flex -space-x-2">
						<KaryaAvatar name={item.author.name} url={item.author.avatarUrl} className="h-7 w-7 text-xs ring-2 ring-card" />
						{(item.contributorAvatars || []).slice(0, 3).map((c, i) => (
							<KaryaAvatar key={i} name={c.name} url={c.avatarUrl} className="h-7 w-7 text-[10px] ring-2 ring-card" />
						))}
					</span>
					<span className="truncate text-sm text-muted-foreground">
						{item.author.name}
						{item.author.angkatan ? ` · Angkatan ${item.author.angkatan}` : ''}
					</span>
				</div>
			</div>
		</Link>
	);
}

/** Kartu karya di beranda: bentuk, ukuran gambar, dan urutan isinya sama dengan kartu berita dan galeri. */
export function KaryaHomeCard({ item }: { item: Card }) {
	const cover = useCoverUrl(item.coverUrl, item.coverGenerated);
	const isRepoOg = /opengraph\.githubassets\.com|gitlab\.com\/uploads|avatar/.test(cover);
	const href = KARYA_PATHS.project(item.slug);
	return (
		<article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card transition-[border-color,box-shadow,transform] duration-200 focus-within:ring-2 focus-within:ring-primary/40 hover:border-primary/35 hover:shadow-md active:scale-[0.99] sm:rounded-2xl">
			<Link href={href} tabIndex={-1} className={cn('relative block aspect-[4/3] overflow-hidden sm:aspect-[16/10]', isRepoOg ? 'bg-white' : 'bg-muted')}>
				{cover ? (
					<KaryaImage
						src={cover} alt={item.title}
						variants={item.coverThumb}
						sizes="(min-width: 1024px) 400px, 50vw"
						loading="lazy"
						decoding="async"
						className={cn('h-full w-full transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none', isRepoOg ? 'object-contain' : 'object-cover', item.coverGenerated && 'object-left')}
					/>
				) : (
					<span className="absolute inset-0 grid place-items-center text-muted-foreground">
						<Code2 className="h-8 w-8" aria-hidden />
					</span>
				)}
			</Link>
			<div className="flex flex-1 flex-col p-3 sm:p-6">
				<h3 className="text-sm font-bold leading-snug sm:text-xl">
					<Link href={href} className="line-clamp-2 transition-colors duration-200 group-hover:text-primary">{item.title}</Link>
				</h3>
				<p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground sm:mt-2 sm:text-sm">
					<KaryaAvatar name={item.author.name} url={item.author.avatarUrl} className="h-4 w-4 shrink-0 text-[8px] sm:h-5 sm:w-5 sm:text-[10px]" />
					<span className="truncate">
						{item.author.name}
						{item.author.angkatan ? `, ${item.author.angkatan}` : ''}
					</span>
				</p>
				{item.summary ? <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:line-clamp-3 sm:text-base">{plainText(item.summary)}</p> : null}
				{item.tags.length ? (
					<p className="mt-2 flex flex-wrap gap-1 sm:mt-3">
						{item.tags.slice(0, 2).map((t) => (
							<Badge key={t} variant="secondary" className="max-w-full text-[10px] sm:text-xs">
								<span className="truncate">{t}</span>
							</Badge>
						))}
						{item.tags.length > 2 ? <Badge variant="outline" className="text-[10px] sm:text-xs">+{item.tags.length - 2}</Badge> : null}
					</p>
				) : null}
				<p className="mt-auto pt-2">
					<Link href={href} className="inline-flex min-h-8 items-center text-xs font-medium text-primary hover:text-primary/80 sm:text-sm">Lihat karya</Link>
				</p>
			</div>
		</article>
	);
}

export function KaryaCardSkeleton() {
	return (
		<div className="overflow-hidden rounded-xl border border-border bg-card">
			<div className="aspect-[16/10] animate-pulse bg-muted" />
			<div className="space-y-2 p-4">
				<div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
				<div className="h-3 w-full animate-pulse rounded bg-muted" />
				<div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
			</div>
		</div>
	);
}
