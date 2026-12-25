import type { EventAttachmentPreviewItem } from '@/components/public/event-attachment-preview-dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ChevronRight, ExternalLink, FileText, Share2, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'wouter';

/** Bagian halaman baca (artikel, event, album): berbagi, daftar isi, lampiran, tautan terkait. */
export function ShareButton({ title, text }: { title: string; text?: string }) {
	const { toast } = useToast();
	const share = async () => {
		const url = window.location.href;
		if (navigator.share) {
			await navigator.share({ title, text, url }).catch(() => {});
			return;
		}
		try {
			await navigator.clipboard.writeText(url);
			toast({ title: 'Tautan disalin' });
		} catch {
			toast({ title: 'Tautan belum bisa disalin', description: url, variant: 'destructive' });
		}
	};
	return (
		<Button type="button" variant="outline" onClick={share} className="ui-press h-11 gap-2 rounded-[10px] px-4">
			<Share2 className="h-4 w-4" />
			Bagikan
		</Button>
	);
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="ui-card p-4 sm:p-5" aria-label={title}>
			<h2 className="mb-1 text-base font-bold text-foreground">{title}</h2>
			{children}
		</section>
	);
}

export type LinkRow = { key: string; href: string; icon: LucideIcon; title: string; note?: string };

export function LinkRows({ rows }: { rows: LinkRow[] }) {
	return (
		<ul className="divide-y divide-border">
			{rows.map(({ key, href, icon: Icon, title, note }) => (
				<li key={key}>
					<Link href={href} className="ui-link-row group">
						<span className="ui-link-icon">
							<Icon aria-hidden className="h-[18px] w-[18px]" />
						</span>
						<span className="min-w-0 flex-1">
							<span className="block font-semibold leading-snug text-foreground">{title}</span>
							{note ? <span className="block text-[13px] text-muted-foreground">{note}</span> : null}
						</span>
						<ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
					</Link>
				</li>
			))}
		</ul>
	);
}

export function AttachmentRows({ items, onOpen }: { items: EventAttachmentPreviewItem[]; onOpen: (item: EventAttachmentPreviewItem) => void }) {
	return (
		<ul className="divide-y divide-border">
			{items.map((att, i) => (
				<li key={`${att.url}-${i}`} className="flex items-center gap-1">
					<button type="button" onClick={() => onOpen(att)} className="ui-link-row flex-1 text-left">
						<span className="ui-link-icon">
							<FileText aria-hidden className="h-[18px] w-[18px]" />
						</span>
						<span className="min-w-0 flex-1 break-words font-semibold leading-snug text-foreground">{att.name}</span>
					</button>
					<a
						href={att.url}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`Buka ${att.name} di tab baru`}
						className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-muted-foreground hover:bg-muted hover:text-foreground">
						<ExternalLink className="h-4 w-4" />
					</a>
				</li>
			))}
		</ul>
	);
}

/** Daftar isi dari judul di dalam artikel; tidak tampil bila judulnya kurang dari tiga. */
export function Outline({ content }: { content: string }) {
	const [items, setItems] = useState<{ id: string; text: string; deep: boolean }[]>([]);
	useEffect(() => {
		const found = Array.from(document.querySelectorAll<HTMLElement>('.berita-content :is(h1, h2, h3, h4)')).filter((h) => h.textContent?.trim());
		found.forEach((h, i) => (h.id ||= `bagian-${i + 1}`));
		setItems(found.map((h) => ({ id: h.id, text: h.textContent!.trim(), deep: h.tagName > 'H2' })));
	}, [content]);
	if (items.length < 3) return null;
	return (
		<details className="ui-card ui-outline">
			<summary>Daftar isi</summary>
			<ol>
				{items.map((it) => (
					<li key={it.id} className={it.deep ? 'pl-4' : undefined}>
						<button
							type="button"
							onClick={() => {
								const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
								document.getElementById(it.id)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
							}}>
							{it.text}
						</button>
					</li>
				))}
			</ol>
		</details>
	);
}
