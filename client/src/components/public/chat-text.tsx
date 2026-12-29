import { parseChat, parseInline, type Block, type Inline } from '@/lib/chat-markup';
import { Check, Copy } from 'lucide-react';
import { Fragment, useMemo, useState, type ReactNode } from 'react';

/**
 * Menampilkan jawaban AI: tebal, miring, coret, sorot, judul, daftar bertingkat, kotak centang, tabel, kutipan, kode, rumus,
 * gambar, dan tautan. Dirangkai menjadi elemen React, bukan HTML mentah, jadi tulisan dari AI tidak pernah dijalankan sebagai kode.
 */
type Open = (href: string, label: string) => void;

function Anchor({ href, label, open, children }: { href: string; label: string; open: Open; children: ReactNode }) {
	return (
		<a
			href={href}
			className="font-medium text-primary underline underline-offset-2 [overflow-wrap:anywhere] hover:opacity-80"
			onClick={(e) => {
				if (/^(mailto|tel):/i.test(href) || e.ctrlKey || e.metaKey) return;
				e.preventDefault();
				open(href, label);
			}}>
			{children}
		</a>
	);
}

const draw = (nodes: Inline[], open: Open): ReactNode[] =>
	nodes.map((n, i) => {
		switch (n.type) {
			case 'text':
				return <Fragment key={i}>{n.text}</Fragment>;
			case 'br':
				return <br key={i} />;
			case 'code':
				return <code key={i} className="rounded bg-background/70 px-1 py-0.5 font-mono text-[0.85em] [overflow-wrap:anywhere]">{n.text}</code>;
			case 'math':
				return <span key={i} className="font-serif italic">{n.text}</span>;
			case 'strong':
				return <strong key={i} className="font-bold text-foreground">{draw(n.children, open)}</strong>;
			case 'em':
				return <em key={i}>{draw(n.children, open)}</em>;
			case 'del':
				return <s key={i}>{draw(n.children, open)}</s>;
			case 'mark':
				return <mark key={i} className="rounded bg-primary/25 px-0.5 text-foreground">{draw(n.children, open)}</mark>;
			case 'u':
				return <u key={i} className="underline-offset-2">{draw(n.children, open)}</u>;
			case 'sub':
				return <sub key={i}>{draw(n.children, open)}</sub>;
			case 'sup':
				return <sup key={i}>{draw(n.children, open)}</sup>;
			case 'image':
				// Gambar situs sendiri ditampilkan; yang dari luar cukup tautannya
				if (n.href.startsWith('/')) return <img key={i} src={n.href} alt={n.text} loading="lazy" className="my-1 max-h-56 max-w-full rounded-lg" />;
				return <Anchor key={i} href={n.href} label={n.text || 'gambar'} open={open}>{draw(n.children, open)}</Anchor>;
			default:
				return <Anchor key={i} href={n.href} label={n.text} open={open}>{draw(n.children, open)}</Anchor>;
		}
	});
const Text = ({ text, open }: { text: string; open: Open }) => <>{draw(parseInline(text), open)}</>;

function Code({ text, lang }: { text: string; lang: string }) {
	const [copied, setCopied] = useState(false);
	const copy = () =>
		navigator.clipboard
			?.writeText(text)
			.then(() => {
				setCopied(true);
				window.setTimeout(() => setCopied(false), 1600);
			})
			.catch(() => {});
	return (
		<div className="overflow-hidden rounded-lg bg-background/70">
			<div className="flex items-center justify-between gap-2 px-2.5 pt-1.5 text-xs text-muted-foreground">
				<span>{lang || 'kode'}</span>
				<button type="button" onClick={copy} className="flex min-h-7 items-center gap-1 rounded px-1.5 hover:text-foreground">
					{copied ? <Check className="h-3 w-3" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
					{copied ? 'Tersalin' : 'Salin'}
				</button>
			</div>
			<pre tabIndex={0} className="overflow-x-auto px-2.5 pb-2.5 pt-1 font-mono text-xs leading-relaxed"><code>{text}</code></pre>
		</div>
	);
}

const INDENT = ['', 'ml-4', 'ml-8', 'ml-11'];
const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

function Blocks({ blocks, open }: { blocks: Block[]; open: Open }) {
	return (
		<div className="space-y-2">
			{blocks.map((b, i) => {
				switch (b.type) {
					case 'hr':
						return <hr key={i} className="border-border/60" />;
					case 'h':
						return <p key={i} role="heading" aria-level={Math.min(6, b.level + 2)} className={`pt-1 font-bold leading-snug text-foreground ${b.level < 3 ? 'text-base' : 'text-[0.95rem]'}`}><Text text={b.text} open={open} /></p>;
					case 'code':
						return <Code key={i} text={b.text} lang={b.lang} />;
					case 'math':
						return <p key={i} className="overflow-x-auto whitespace-pre-line rounded-lg bg-background/40 px-3 py-2 text-center font-serif italic">{b.text}</p>;
					case 'quote':
						return (
							<blockquote key={i} className="rounded-md bg-background/40 px-3 py-2">
								{b.title && <p className="mb-1 font-bold text-primary">{b.title}</p>}
								<Blocks blocks={b.blocks} open={open} />
							</blockquote>
						);
					case 'table':
						return (
							<div key={i} tabIndex={0} role="region" aria-label="Tabel" className="overflow-x-auto rounded-lg border border-border/60">
								<table className="w-full border-collapse text-[0.82rem] leading-snug [overflow-wrap:normal] [word-break:normal]">
									<thead className="bg-background/50">
										<tr>{b.head.map((c, n) => <th key={n} scope="col" className={`min-w-16 px-2.5 py-1.5 font-bold text-foreground ${ALIGN[b.align[n]]}`}><Text text={c} open={open} /></th>)}</tr>
									</thead>
									<tbody>
										{b.rows.map((row, r) => (
											<tr key={r} className="border-t border-border/50">{row.map((c, n) => <td key={n} className={`min-w-16 px-2.5 py-1.5 align-top ${ALIGN[b.align[n]]}`}><Text text={c} open={open} /></td>)}</tr>
										))}
									</tbody>
								</table>
							</div>
						);
					case 'list': {
						const List = b.ordered ? 'ol' : 'ul';
						return (
							<List key={i} role="list" className="space-y-1">
								{b.items.map((item, n) => (
									<li key={n} className={`flex gap-2 ${INDENT[Math.min(item.depth, 3)]}`}>
										{item.done !== undefined ? (
											<span role="img" aria-label={item.done ? 'Selesai' : 'Belum'} className={`mt-[0.25em] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${item.done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground'}`}>{item.done && <Check className="h-3 w-3" aria-hidden />}</span>
										) : item.n ? (
											<span className="shrink-0 font-semibold tabular-nums text-primary">{item.n}.</span>
										) : (
											<span aria-hidden className={`mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full ${item.depth % 2 ? 'border border-primary' : 'bg-primary'}`} />
										)}
										<span className="min-w-0 flex-1"><Text text={item.text} open={open} /></span>
									</li>
								))}
							</List>
						);
					}
					default:
						return <p key={i}><Text text={b.text} open={open} /></p>;
				}
			})}
		</div>
	);
}

export function ChatText({ text, onOpen }: { text: string; onOpen: Open }) {
	const blocks = useMemo(() => parseChat(text), [text]);
	return <Blocks blocks={blocks} open={onOpen} />;
}
