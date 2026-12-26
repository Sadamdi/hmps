import type { ArchiveFilterBarProps } from '@/components/public/archive/archive-filter-bar';
import { PageBreadcrumb, type BreadcrumbItem } from '@/components/public/page-breadcrumb';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { Link } from 'wouter';
import { CampusPiece, type CampusPieceName } from './campus';
import { PageScene, type PageSceneName } from './page-scene';
import encoStill from './mascot/still.webp';

export function fallbackImage(e: SyntheticEvent<HTMLImageElement>) {
	if (!e.currentTarget.src.endsWith(DEFAULT_IMAGE_URL)) e.currentTarget.src = DEFAULT_IMAGE_URL;
}

export function shortDate(value: string | Date) {
	return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Kepala halaman ringkas: jejak, judul, satu baris keterangan. */
export function PageHead({
	breadcrumb,
	title,
	line,
	action,
	campus,
	scene,
}: {
	breadcrumb: BreadcrumbItem[];
	title: string;
	line?: ReactNode;
	action?: ReactNode;
	campus?: CampusPieceName;
	/** Adegan Enco dan kampus di sisi kanan; di HP mengecil di samping judul. */
	scene?: PageSceneName;
}) {
	if (scene) {
		return (
			<header className="ui-page-head has-scene">
				<div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
					<PageBreadcrumb items={breadcrumb} />
					<div className="ui-head-row">
						<div className="min-w-0 flex-1 pb-5 sm:pb-7">
							<h1 className="text-[28px] font-bold leading-tight text-foreground sm:text-[40px]">{title}</h1>
							{line ? <div className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">{line}</div> : null}
							{action ? <div className="mt-4 flex flex-wrap gap-2">{action}</div> : null}
						</div>
						<PageScene name={scene} />
					</div>
				</div>
			</header>
		);
	}
	return (
		<header className={cn('ui-page-head', campus && 'has-campus')}>
			<div className="relative mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-x-6 gap-y-4 px-4 pb-5 pt-6 sm:px-6 sm:pt-8 lg:px-8">
				<div className="min-w-0">
					<PageBreadcrumb items={breadcrumb} />
					<h1 className="text-3xl font-bold text-foreground sm:text-[40px] sm:leading-tight">{title}</h1>
					{line ? <div className="mt-2 max-w-2xl text-[15px] leading-6 text-muted-foreground">{line}</div> : null}
				</div>
				{action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
				{campus ? <CampusPiece name={campus} side="right" className="ui-head-campus" /> : null}
			</div>
		</header>
	);
}

export type Chip = { key: string; label: ReactNode; active: boolean; onClick: () => void };

export function ChipRow({ label, chips, className }: { label: string; chips: Chip[]; className?: string }) {
	return (
		<div role="group" aria-label={label} className={cn('ui-chips', className)}>
			{chips.map((c) => (
				<button
					key={c.key}
					type="button"
					aria-pressed={c.active}
					onClick={c.onClick}
					className={cn('ui-chip ui-press', c.active && 'is-active')}>
					{c.label}
				</button>
			))}
		</div>
	);
}

const FIELD =
	'h-11 w-full min-w-0 rounded-[10px] border border-input bg-background px-3 text-[15px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Pencarian, tombol Saring (dialog), dan chip topik. Isi saringannya sama dengan tampilan lama. */
export function ArchiveTools({
	searchValue,
	onSearchChange,
	searchPlaceholder,
	groups = [],
	sort,
	dateRange,
	activeChips = [],
	onClearAll,
	resultText,
	children,
}: ArchiveFilterBarProps) {
	const [open, setOpen] = useState(false);
	const shown = groups.filter((g) => g.options.length > 0);
	const hasPanel = shown.length > 0 || !!sort || !!dateRange;
	const narrowed = activeChips.length > 0 || searchValue.trim() !== '';

	return (
		<div className="space-y-3">
			<div className="flex gap-2">
				<div className="relative min-w-0 flex-1">
					<Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
					<input
						type="search"
						value={searchValue}
						onChange={(e) => onSearchChange(e.target.value)}
						placeholder={searchPlaceholder}
						aria-label={searchPlaceholder}
						className={cn(FIELD, 'ui-search bg-card pl-11 pr-11')}
					/>
					{searchValue ? (
						<button
							type="button"
							aria-label="Hapus pencarian"
							onClick={() => onSearchChange('')}
							className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-muted-foreground hover:text-foreground">
							<X className="h-4 w-4" />
						</button>
					) : null}
				</div>
				{hasPanel ? (
					<Button type="button" variant="outline" aria-haspopup="dialog" onClick={() => setOpen(true)} className="ui-press h-11 shrink-0 gap-2 rounded-[10px] px-4">
						<SlidersHorizontal className="h-4 w-4" />
						Saring
						{activeChips.length > 0 ? (
							<span className="grid h-5 min-w-5 place-items-center rounded-md bg-primary px-1 text-xs font-bold text-primary-foreground">
								{activeChips.length}
							</span>
						) : null}
					</Button>
				) : null}
			</div>

			{children}

			<div aria-live="polite" className={cn('flex flex-wrap items-center gap-2', !narrowed && 'sr-only')}>
				{resultText ? <p className="mr-1 text-sm text-muted-foreground">{resultText}</p> : null}
				{activeChips.map((chip) => (
					<button
						key={chip.key}
						type="button"
						onClick={chip.onRemove}
						aria-label={`Hapus filter ${chip.label}`}
						className="ui-press inline-flex min-h-10 items-center gap-1.5 rounded-[10px] bg-primary/10 px-3 text-sm font-semibold text-primary">
						{chip.label}
						<X className="h-3.5 w-3.5" />
					</button>
				))}
			</div>

			{hasPanel ? (
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogContent className="max-w-xl bg-card">
						<DialogHeader className="text-left">
							<DialogTitle>Saring</DialogTitle>
							<DialogDescription className="sr-only">Urutkan dan persempit daftar.</DialogDescription>
						</DialogHeader>
						{sort || dateRange ? (
							<div className="grid gap-4 sm:grid-cols-2">
								{sort ? (
									<label className="block space-y-1.5 text-sm font-semibold">
										Urutkan
										<select value={sort.value} onChange={(e) => sort.onChange(e.target.value)} className={cn(FIELD, 'font-normal')}>
											{sort.options.map((o) => (
												<option key={o.value} value={o.value}>
													{o.label}
												</option>
											))}
										</select>
									</label>
								) : null}
								{dateRange ? (
									<fieldset className="space-y-1.5 text-sm">
										<legend className="font-semibold">Rentang tanggal</legend>
										<div className="flex items-center gap-2">
											<input
												type="date"
												aria-label="Dari tanggal"
												value={dateRange.from}
												max={dateRange.to || undefined}
												onChange={(e) => dateRange.onChange(e.target.value, dateRange.to)}
												className={cn(FIELD, 'px-2 text-sm')}
											/>
											<input
												type="date"
												aria-label="Sampai tanggal"
												value={dateRange.to}
												min={dateRange.from || undefined}
												onChange={(e) => dateRange.onChange(dateRange.from, e.target.value)}
												className={cn(FIELD, 'px-2 text-sm')}
											/>
										</div>
									</fieldset>
								) : null}
							</div>
						) : null}
						{shown.map((group) => (
							<fieldset key={group.key} className="min-w-0">
								<legend className="mb-2 text-sm font-semibold">{group.label}</legend>
								<div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto overscroll-contain p-0.5">
									{group.options.map((opt) => {
										const on = group.isSelected(opt.value);
										return (
											<button
												key={opt.value}
												type="button"
												aria-pressed={on}
												onClick={() => group.onSelect(opt.value)}
												className={cn('ui-chip is-small ui-press', on && 'is-active')}>
												{opt.label}
											</button>
										);
									})}
								</div>
							</fieldset>
						))}
						<div className="flex gap-2 pt-1">
							{onClearAll ? (
								<Button type="button" variant="outline" className="ui-press h-11 rounded-[10px]" onClick={onClearAll} disabled={!narrowed}>
									Hapus saringan
								</Button>
							) : null}
							<Button type="button" className="ui-press h-11 flex-1 rounded-[10px]" onClick={() => setOpen(false)}>
								Tampilkan hasil
							</Button>
						</div>
					</DialogContent>
				</Dialog>
			) : null}
		</div>
	);
}

/** Kartu foto tanpa bingkai: seluruh kartu satu tautan. */
export function PhotoCard({
	href,
	image,
	title,
	meta,
	text,
	badge,
	as: Heading = 'h3',
	size = 640,
	className,
}: {
	href: string;
	image?: string;
	title: string;
	meta?: ReactNode;
	text?: string;
	badge?: ReactNode;
	as?: 'h2' | 'h3';
	size?: 320 | 640 | 1280;
	className?: string;
}) {
	return (
		<Link href={href} className={cn('ui-photo-card group', className)}>
			<span className="ui-photo">
				<img src={thumb(image || DEFAULT_IMAGE_URL, size)} alt="" loading="lazy" decoding="async" onError={fallbackImage} />
				{badge ? <span className="absolute left-2 top-2">{badge}</span> : null}
			</span>
			{meta ? <span className="mt-2.5 block text-[13px] text-muted-foreground">{meta}</span> : null}
			<Heading className="mt-1 line-clamp-3 text-[15px] font-semibold leading-snug text-foreground sm:text-[17px]">{title}</Heading>
			{text ? <span className="mt-1.5 line-clamp-2 hidden text-sm leading-6 text-muted-foreground sm:block">{text}</span> : null}
		</Link>
	);
}

/** Baris ringkas: foto kecil di kiri, judul dan keterangan di kanan. */
export function PhotoRow({ href, image, title, meta }: { href: string; image?: string; title: string; meta?: ReactNode }) {
	return (
		<Link href={href} className="ui-photo-row group">
			<span className="ui-photo">
				<img src={thumb(image || DEFAULT_IMAGE_URL, 320)} alt="" loading="lazy" decoding="async" onError={fallbackImage} />
			</span>
			<span className="min-w-0">
				<span className="line-clamp-2 font-semibold leading-snug text-foreground">{title}</span>
				{meta ? <span className="mt-1 block text-[13px] text-muted-foreground">{meta}</span> : null}
			</span>
		</Link>
	);
}

export function LoadMore({ shown, total, noun, onMore }: { shown: number; total: number; noun: string; onMore: () => void }) {
	if (shown >= total) {
		return total > 6 ? <p className="mt-10 text-center text-sm text-muted-foreground">Semua {total} {noun} sudah tampil.</p> : null;
	}
	return (
		<div className="mt-10 flex flex-col items-center gap-2">
			<Button type="button" variant="outline" onClick={onMore} className="ui-press h-11 rounded-[10px] px-6">
				Tampilkan lebih banyak
			</Button>
			<p className="text-sm text-muted-foreground">
				{shown} dari {total} {noun}
			</p>
		</div>
	);
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
	return (
		<div className="flex flex-col items-center py-14 text-center">
			<img src={encoStill} alt="" width={265} height={420} loading="lazy" className="mb-5 h-32 w-auto" />
			<p className="text-lg font-semibold text-foreground">{title}</p>
			{text ? <p className="mt-1 text-[15px] text-muted-foreground">{text}</p> : null}
			{action ? <div className="mt-5">{action}</div> : null}
		</div>
	);
}
