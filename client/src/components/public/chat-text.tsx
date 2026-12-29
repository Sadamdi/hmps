import { Fragment, useMemo, type ReactNode } from 'react';

/**
 * Menampilkan jawaban AI yang memakai penanda Markdown: tebal, miring, kode, judul, daftar, kutipan, dan tautan.
 * Dirangkai menjadi elemen React, bukan HTML mentah, jadi tulisan dari AI tidak pernah dijalankan sebagai kode.
 */
type Block =
	| { type: 'p'; lines: string[] }
	| { type: 'quote'; lines: string[] }
	| { type: 'h'; lines: string[] }
	| { type: 'ul' | 'ol'; items: { text: string; deep: boolean }[]; start: number }
	| { type: 'code'; lines: string[] }
	| { type: 'hr' };

const BULLET = /^(\s*)(?:[-*+•▪◦]|–)\s+(.+)$/;
const NUMBER = /^(\s*)(\d{1,3})[.)]\s+(.+)$/;

export function parseChat(text: string): Block[] {
	const out: Block[] = [];
	const last = () => out[out.length - 1];
	let code: string[] | null = null;
	let gap = false;
	for (const raw of text.replace(/\r/g, '').split('\n')) {
		if (/^\s*```/.test(raw)) {
			if (code) {
				out.push({ type: 'code', lines: code });
				code = null;
			} else code = [];
			continue;
		}
		if (code) {
			code.push(raw);
			continue;
		}
		const line = raw.trimEnd();
		if (!line.trim()) {
			gap = true;
			continue;
		}
		const wasGap = gap;
		gap = false;
		const prev = last();
		const heading = /^\s*#{1,6}\s+(.+?)\s*#*$/.exec(line);
		const bullet = BULLET.exec(line);
		const number = NUMBER.exec(line);
		if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) out.push({ type: 'hr' });
		else if (heading) out.push({ type: 'h', lines: [heading[1].replace(/^\*\*(.+)\*\*$/, '$1')] });
		else if (bullet) {
			const item = { text: bullet[2], deep: bullet[1].length >= 2 };
			if (prev?.type === 'ul') prev.items.push(item);
			// Rincian di bawah satu nomor tetap menjadi bagian daftar bernomornya
			else if (prev?.type === 'ol' && item.deep) prev.items.push(item);
			else out.push({ type: 'ul', items: [item], start: 1 });
		} else if (number) {
			const item = { text: number[3], deep: false };
			if (prev?.type === 'ol') prev.items.push(item);
			else out.push({ type: 'ol', items: [item], start: Number(number[2]) });
		} else if (/^\s*>\s?/.test(line)) {
			const quote = line.replace(/^\s*>\s?/, '');
			if (prev?.type === 'quote' && !wasGap) prev.lines.push(quote);
			else out.push({ type: 'quote', lines: [quote] });
		} else if (!wasGap && prev?.type === 'p') prev.lines.push(line);
		else if (!wasGap && (prev?.type === 'ul' || prev?.type === 'ol')) prev.items[prev.items.length - 1].text += `\n${line.trim()}`;
		else out.push({ type: 'p', lines: [line] });
	}
	// Jawabannya terpotong di tengah kode: tetap ditampilkan
	if (code?.length) out.push({ type: 'code', lines: code });
	return out;
}

/** Hanya alamat web, surel, telepon, dan halaman situs ini yang dijadikan tautan. */
const safeLink = (url: string) => (/^(https?:\/\/|mailto:|tel:)/i.test(url) || /^\/(?!\/)/.test(url) ? url : null);
const INLINE = /(`[^`\n]+`)|\[([^\]\n]{1,160})\]\(([^()\s]+(?:\([^()\s]*\))?)\)|\*\*\*([^*\n]+?)\*\*\*|\*\*(\S(?:.*?\S)?)\*\*|__(\S(?:.*?\S)?)__|~~(\S(?:.*?\S)?)~~|(?<![\w*])\*(\S(?:[^*\n]*?\S)?)\*(?![\w*])|(?<!\w)_(\S(?:[^_\n]*?\S)?)_(?!\w)|(https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?])/g;
type Open = (href: string, label: string) => void;
const LINK = 'font-medium text-primary underline underline-offset-2 hover:opacity-80 break-all';

function Anchor({ href, label, open, children }: { href: string; label: string; open: Open; children?: ReactNode }) {
	return (
		<a
			href={href}
			className={LINK}
			onClick={(e) => {
				if (/^(mailto|tel):/i.test(href) || e.ctrlKey || e.metaKey) return;
				e.preventDefault();
				open(href, label);
			}}>
			{children ?? label}
		</a>
	);
}

function inline(text: string, open: Open, depth = 0): ReactNode[] {
	const out: ReactNode[] = [];
	let from = 0;
	// Penanda yang tidak berpasangan (jawaban terpotong) dibuang, bukan ditampilkan
	const plain = (t: string) => t && out.push(depth ? t : t.replace(/\*\*/g, ''));
	for (const m of Array.from(text.matchAll(INLINE))) {
		const [all, code, label, url, both, bold, bold2, strike, italic, italic2, bare] = m;
		const key = m.index;
		plain(text.slice(from, key));
		from = key + all.length;
		const nested = (t: string) => (depth < 3 ? inline(t, open, depth + 1) : t);
		if (code) out.push(<code key={key} className="rounded bg-background/70 px-1 py-0.5 font-mono text-[0.85em]">{code.slice(1, -1)}</code>);
		else if (label !== undefined) {
			const href = safeLink(url);
			out.push(href ? <Anchor key={key} href={href} label={label} open={open}>{nested(label)}</Anchor> : <Fragment key={key}>{nested(label)}</Fragment>);
		} else if (bare) out.push(<Anchor key={key} href={bare} label={bare.replace(/^https?:\/\/(www\.)?/, '')} open={open} />);
		else if (both) out.push(<strong key={key} className="font-bold"><em>{nested(both)}</em></strong>);
		else if (bold ?? bold2) out.push(<strong key={key} className="font-bold text-foreground">{nested(bold ?? bold2)}</strong>);
		else if (strike) out.push(<s key={key}>{nested(strike)}</s>);
		else out.push(<em key={key}>{nested(italic ?? italic2)}</em>);
	}
	plain(text.slice(from));
	return out;
}
const lines = (list: string[], open: Open) =>
	list.map((l, i) => (
		<Fragment key={i}>
			{i > 0 && <br />}
			{inline(l, open)}
		</Fragment>
	));

export function ChatText({ text, onOpen }: { text: string; onOpen: Open }) {
	const blocks = useMemo(() => parseChat(text), [text]);
	return (
		<div className="space-y-2">
			{blocks.map((b, i) => {
				if (b.type === 'hr') return <hr key={i} className="border-border/60" />;
				if (b.type === 'h') return <p key={i} className="pt-1 text-[0.95rem] font-bold leading-snug text-foreground">{lines(b.lines, onOpen)}</p>;
				if (b.type === 'code') return <pre key={i} className="overflow-x-auto rounded-lg bg-background/70 p-2 font-mono text-xs"><code>{b.lines.join('\n')}</code></pre>;
				if (b.type === 'quote') return <blockquote key={i} className="rounded-md bg-background/40 px-3 py-1.5 italic">{lines(b.lines, onOpen)}</blockquote>;
				if (b.type === 'p') return <p key={i}>{lines(b.lines, onOpen)}</p>;
				let n = b.start - 1;
				const List = b.type;
				return (
					<List key={i} className="space-y-1" role="list">
						{b.items.map((item, j) => {
							const numbered = b.type === 'ol' && !item.deep;
							if (numbered) n++;
							return (
								<li key={j} className={`flex gap-2 ${item.deep ? 'pl-4' : ''}`}>
									<span aria-hidden={!numbered} className={numbered ? 'shrink-0 font-semibold tabular-nums text-primary' : 'mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-primary'}>{numbered ? `${n}.` : null}</span>
									<span className="min-w-0 flex-1">{lines(item.text.split('\n'), onOpen)}</span>
								</li>
							);
						})}
					</List>
				);
			})}
		</div>
	);
}
