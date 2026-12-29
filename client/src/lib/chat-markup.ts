/**
 * Membaca jawaban AI yang memakai Markdown (juga sedikit HTML dan rumus) menjadi susunan yang siap ditampilkan.
 * Hanya mengurai tulisan; yang menggambar adalah `components/public/chat-text.tsx`.
 * Tanpa lookbehind di regex: peramban iPhone lama gagal memuat berkasnya.
 */
export interface ListItem {
	text: string;
	/** 0 = paling luar */
	depth: number;
	/** Nomor yang tampil; tanpa nomor berarti bulatan */
	n?: number;
	/** Kotak centang */
	done?: boolean;
}
export type Block =
	| { type: 'p'; text: string }
	| { type: 'h'; text: string; level: number }
	| { type: 'quote'; blocks: Block[]; title?: string }
	| { type: 'list'; ordered: boolean; items: ListItem[] }
	| { type: 'table'; head: string[]; align: ('left' | 'center' | 'right')[]; rows: string[][] }
	| { type: 'code'; text: string; lang: string }
	| { type: 'math'; text: string }
	| { type: 'hr' };
export type Inline =
	| { type: 'text' | 'code' | 'math'; text: string }
	| { type: 'br' }
	| { type: 'strong' | 'em' | 'del' | 'mark' | 'u' | 'sub' | 'sup'; children: Inline[] }
	| { type: 'link' | 'image'; href: string; text: string; children: Inline[] };

/* ---------- Merapikan sebelum dibaca ---------- */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '–', hellip: '…', bull: '•', middot: '·', copy: '©', reg: '®', times: '×', divide: '÷', deg: '°', rarr: '→', larr: '←', check: '✓', lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"' };
const decode = (t: string) =>
	t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, name: string) => {
		if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? all;
		const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
		return code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : all;
	});
/** Bagian di luar kode saja; isi kode ditampilkan persis seperti ditulis. */
export const outsideCode = (text: string, change: (part: string) => string) =>
	text.split(/(^[ \t]*```[\s\S]*?(?:^[ \t]*```[ \t]*$|$(?![\s\S]))|^[ \t]*~~~[\s\S]*?(?:^[ \t]*~~~[ \t]*$|$(?![\s\S]))|`[^`\n]+`)/m).map((part, i) => (i % 2 ? part : change(part))).join('');
/** Tag HTML yang kadang dipakai AI diubah ke penanda yang sama. Tag lain dibiarkan tampil sebagai tulisan. */
const fromHtml = (t: string) =>
	t
		.replace(/<br\s*\/?>/gi, '\u2028')
		.replace(/<hr\s*\/?>/gi, '\n\n---\n\n')
		.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**')
		.replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '*$2*')
		.replace(/<(del|s|strike)>([\s\S]*?)<\/\1>/gi, '~~$2~~')
		.replace(/<mark>([\s\S]*?)<\/mark>/gi, '==$1==')
		.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/gi, (_, n: string, x: string) => `\n\n${'#'.repeat(Number(n))} ${x}\n\n`)
		.replace(/<a\s[^>]*href="([^"\s]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
		.replace(/<li>([\s\S]*?)<\/li>/gi, '\n- $1')
		.replace(/<(ul|ol)>([\s\S]*?)<\/\1>/gi, '\n$2\n')
		.replace(/<p>([\s\S]*?)<\/p>/gi, '\n\n$1\n\n');

/* ---------- Rumus ---------- */

const SIGNS: Record<string, string> = { times: '×', cdot: '·', div: '÷', pm: '±', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', infty: '∞', sum: 'Σ', prod: 'Π', int: '∫', partial: '∂', nabla: '∇', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', emptyset: '∅', forall: '∀', exists: '∃', neg: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', implies: '⇒', iff: '⇔', Leftrightarrow: '⇔', ldots: '…', cdots: '⋯', dots: '…', degree: '°', circ: '°', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', omega: 'ω', Delta: 'Δ', Gamma: 'Γ', Theta: 'Θ', Lambda: 'Λ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Omega: 'Ω', quad: '  ', qquad: '   ' };
const RAISED: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ' };
const LOWERED: Record<string, string> = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', i: 'ᵢ', j: 'ⱼ', n: 'ₙ', x: 'ₓ' };
const shift = (map: Record<string, string>, mark: string) => (_: string, group?: string, one?: string) => {
	const x = group ?? one ?? '';
	return x && x.split('').every((c) => map[c]) ? x.split('').map((c) => map[c]).join('') : `${mark}${x.length > 1 ? `(${x})` : x}`;
};
/** Rumus LaTeX sederhana menjadi tulisan biasa yang terbaca. */
export function readableMath(tex: string): string {
	let t = tex.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|textbf|boxed)\{([^{}]*)\}/g, '$1').replace(/\\(?:left|right|displaystyle|,|;|!|:)/g, '').replace(/\\\\/g, '\n');
	for (let i = 0; i < 4; i++) t = t.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => `${/[+\-\s]/.test(a.trim()) ? `(${a})` : a}/${/[+\-\s*×]/.test(b.trim()) ? `(${b})` : b}`).replace(/\\sqrt\{([^{}]*)\}/g, '√($1)');
	return t
		.replace(/\\([a-zA-Z]+)/g, (_, name: string) => SIGNS[name] ?? name)
		.replace(/\\([%$#&_{}])/g, '$1')
		.replace(/\^(?:\{([^{}]*)\}|(\S))/g, shift(RAISED, '^'))
		.replace(/_(?:\{([^{}]*)\}|(\S))/g, shift(LOWERED, '_'))
		.replace(/[{}]/g, '')
		.replace(/[ \t]{2,}/g, ' ')
		.trim();
}

/* ---------- Susunan besar ---------- */

const MARKER = /^(\s*)(?:([-*+•▪◦●○‣·]|–)|(\d{1,3}|[a-z])[.)])\s+(\S.*)$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const NOTES: Record<string, string> = { note: 'Catatan', tip: 'Saran', important: 'Penting', warning: 'Peringatan', caution: 'Hati-hati' };
const indentOf = (s: string) => (/^\s*/.exec(s)?.[0] ?? '').replace(/\t/g, '    ').length;
function cells(line: string): string[] {
	const out = [''];
	let code = false;
	const t = line.trim().replace(/^\|/, '');
	for (let i = 0; i < t.length; i++) {
		if (t[i] === '`') code = !code;
		if (t[i] === '\\' && t[i + 1] === '|') {
			out[out.length - 1] += '|';
			i++;
		} else if (t[i] === '|' && !code) out.push('');
		else out[out.length - 1] += t[i];
	}
	if (/\|\s*$/.test(t)) out.pop();
	return out.map((c) => c.trim());
}

export function parseChat(source: string): Block[] {
	return readBlocks(outsideCode(source.replace(/\r\n?/g, '\n'), (t) => decode(fromHtml(t)).replace(/\bRp (?=\d)/g, 'Rp\u00a0')).split('\n'), 0);
}
function readBlocks(rows: string[], level: number): Block[] {
	const out: Block[] = [];
	let list: { block: Extract<Block, { type: 'list' }>; indents: number[]; counts: number[] } | null = null;
	let gap = false;
	for (let i = 0; i < rows.length; i++) {
		const raw = rows[i].trimEnd();
		const line = raw.trim();
		const prev = out[out.length - 1];

		const fence = /^(`{3,}|~{3,})\s*([\w+#.-]*)/.exec(line);
		if (fence) {
			const indent = indentOf(raw);
			const code: string[] = [];
			// Jawaban yang terpotong di tengah kode tetap ditampilkan
			while (++i < rows.length && !rows[i].trim().startsWith(fence[1])) code.push(rows[i].slice(Math.min(indent, indentOf(rows[i]))));
			if (code.some((c) => c.trim())) out.push({ type: 'code', lang: fence[2], text: code.join('\n').replace(/\s+$/, '') });
			list = null;
			gap = false;
			continue;
		}
		if (!line) {
			gap = true;
			continue;
		}
		const wasGap = gap;
		gap = false;

		const math = /^(\$\$|\\\[)(.*)$/.exec(line);
		if (math) {
			const end = math[1] === '$$' ? '$$' : '\\]';
			let body = math[2];
			while (!body.includes(end) && i + 1 < rows.length) body += `\n${rows[++i]}`;
			const [formula, rest = ''] = [body.split(end)[0], body.split(end).slice(1).join(end)];
			out.push({ type: 'math', text: readableMath(formula) });
			if (rest.trim() && !/^[.,;]$/.test(rest.trim())) out.push({ type: 'p', text: rest.trim() });
			list = null;
			continue;
		}
		if (RULE.test(line)) {
			out.push({ type: 'hr' });
			list = null;
			continue;
		}
		const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
		if (heading) {
			out.push({ type: 'h', level: heading[1].length, text: heading[2].replace(/^\*\*([^*]+)\*\*(:?)$/, '$1$2') });
			list = null;
			continue;
		}
		if (/^={3,}$/.test(line) && prev?.type === 'p' && !wasGap) {
			out[out.length - 1] = { type: 'h', level: 1, text: prev.text };
			continue;
		}
		if (/^>/.test(line) && level < 4) {
			const inner: string[] = [];
			for (; i < rows.length && /^\s*>/.test(rows[i]); i++) inner.push(rows[i].replace(/^\s*>\s?/, ''));
			i--;
			const note = /^\[!(\w+)\]\s*(.*)$/.exec(inner[0]?.trim() ?? '');
			const title = note ? NOTES[note[1].toLowerCase()] : undefined;
			if (title) inner[0] = note![2];
			out.push({ type: 'quote', title, blocks: readBlocks(inner, level + 1) });
			list = null;
			continue;
		}
		if (line.includes('|') && rows[i + 1]?.includes('-') && rows[i + 1].includes('|') && DIVIDER.test(rows[i + 1])) {
			const head = cells(line);
			const align = cells(rows[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : 'left'));
			const body: string[][] = [];
			for (i += 2; i < rows.length && rows[i].includes('|') && rows[i].trim(); i++) {
				const row = cells(rows[i]);
				body.push(head.map((_, n) => row[n] ?? ''));
			}
			i--;
			out.push({ type: 'table', head, align: head.map((_, n) => align[n] ?? 'left'), rows: body });
			list = null;
			continue;
		}

		const item = MARKER.exec(raw);
		// "a. satu" hanya dianggap daftar bila memang berurutan dari a
		const letter = item?.[3] && /[a-z]/.test(item[3]) ? item[3].charCodeAt(0) - 96 : 0;
		if (item && !(letter && !(letter === 1 && /^\s*b[.)]\s/.test(rows[i + 1] ?? '')) && !(list && letter === (list.counts[list.counts.length - 1] ?? 0) + 1))) {
			const indent = indentOf(raw);
			const ordered = !!item[3];
			if (list && indent <= list.indents[0] && list.block.ordered !== ordered) list = null;
			if (!list) {
				const block: Block = { type: 'list', ordered, items: [] };
				out.push(block);
				list = { block, indents: [indent], counts: [0] };
			}
			while (list.indents.length > 1 && indent < list.indents[list.indents.length - 1]) {
				list.indents.pop();
				list.counts.pop();
			}
			if (indent >= list.indents[list.indents.length - 1] + 2) {
				list.indents.push(indent);
				list.counts.push(0);
			}
			const depth = list.indents.length - 1;
			const task = /^\[([ xX✓])\]\s+(.*)$/.exec(item[4]);
			const written = letter || Number(item[3]);
			// AI kadang menomori semuanya "1."
			const n = ordered ? (written > list.counts[depth] ? written : list.counts[depth] + 1) : undefined;
			if (n) list.counts[depth] = n;
			list.block.items.push({ text: task ? task[2] : item[4], depth, n, ...(task && { done: task[1] !== ' ' }) });
			continue;
		}
		if (list && (!wasGap || indentOf(raw) >= 2)) {
			const last: ListItem = list.block.items[list.block.items.length - 1];
			last.text += `\n${line}`;
			continue;
		}
		list = null;
		if (prev?.type === 'p' && !wasGap) prev.text += `\n${line}`;
		else out.push({ type: 'p', text: line });
	}
	return out;
}

/* ---------- Di dalam kalimat ---------- */

/** Alamat web, surel, telepon, dan halaman situs ini saja. */
export const safeLink = (url: string) => (/^(https?:\/\/|mailto:|tel:)/i.test(url) || /^\/(?![/\\])/.test(url) ? url : null);
const WORD = /[A-Za-z0-9À-ɏ]/;
type Rule = [RegExp, (m: RegExpExecArray, inner: (t: string) => Inline[]) => Inline | null, needsEdge?: 'word' | 'star'];
/** Dicoba berurutan di tiap posisi; semuanya harus mulai tepat di posisi itu. */
const RULES: Record<string, Rule[]> = {
	'\\': [
		[/^\\\(([\s\S]+?)\\\)/, (m) => ({ type: 'math', text: readableMath(m[1]) })],
		[/^\\([\\`*_{}[\]()#+\-.!|~>$<=&])/, (m) => ({ type: 'text', text: m[1] })],
	],
	'`': [[/^(`+)([\s\S]*?[^`])\1(?!`)/, (m) => ({ type: 'code', text: m[2].replace(/^ (.+) $/, '$1') })]],
	'!': [[/^!\[([^\]\n]*)\]\(\s*<?([^()\s>]+(?:\([^()\s]*\)[^()\s>]*)*)>?(?:\s+["'][^"'\n]*["'])?\s*\)/, (m, inner) => link('image', m[2], m[1], inner)]],
	'[': [
		[/^\[\^([\w-]{1,20})\](:?)\s?/, (m) => (m[2] ? { type: 'text', text: `${m[1]}. ` } : { type: 'sup', children: [{ type: 'text', text: m[1] }] })],
		[/^\[((?:[^[\]\n]|\[[^[\]\n]*\]){1,240})\]\(\s*<?([^()\s>]+(?:\([^()\s]*\)[^()\s>]*)*)>?(?:\s+["'][^"'\n]*["'])?\s*\)/, (m, inner) => link('link', m[2], m[1], inner)],
	],
	'<': [
		[/^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i, (m, inner) => link('link', m[1], shortUrl(m[1]), inner)],
		[/^<([\w.+-]+@[\w-]+(?:\.[\w-]+)+)>/, (m, inner) => link('link', `mailto:${m[1]}`, m[1], inner)],
		[/^<(u|sub|sup)>([\s\S]*?)<\/\1>/i, (m, inner) => ({ type: m[1].toLowerCase() as 'u' | 'sub' | 'sup', children: inner(m[2]) })],
	],
	'*': [
		[/^\*\*\*(?=\S)([\s\S]*?[^\s*])\*\*\*/, (m, inner) => ({ type: 'strong', children: [{ type: 'em', children: inner(m[1]) }] })],
		[/^\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*(?!\*))/, (m, inner) => ({ type: 'strong', children: inner(m[1]) })],
		[/^\*(?=[^\s*])((?:[^*\n]|\*\*[^*\n]+\*\*)*?[^\s*])\*(?![\w*])/, (m, inner) => ({ type: 'em', children: inner(m[1]) }), 'star'],
	],
	_: [
		[/^__(?=\S)([\s\S]*?\S)__(?!\w)/, (m, inner) => ({ type: 'strong', children: inner(m[1]) }), 'word'],
		[/^_(?=[^\s_])([^_\n]*[^\s_])_(?!\w)/, (m, inner) => ({ type: 'em', children: inner(m[1]) }), 'word'],
	],
	'~': [[/^~~(?=\S)([\s\S]*?\S)~~/, (m, inner) => ({ type: 'del', children: inner(m[1]) })]],
	'=': [[/^==(?=[^\s=])([^=\n]*[^\s=])==(?!=)/, (m, inner) => ({ type: 'mark', children: inner(m[1]) })]],
	$: [
		[/^\$\$([\s\S]+?)\$\$/, (m) => ({ type: 'math', text: readableMath(m[1]) })],
		// "$5 dan $6" adalah uang, bukan rumus
		[/^\$(?=\S)([^$\n]*[^\s$])\$(?!\d)/, (m) => (/[\\^_=+<>]|^[a-zA-Z]$/.test(m[1]) ? { type: 'math', text: readableMath(m[1]) } : null)],
	],
	h: [[/^https?:\/\/[^\s<>"'`|\u2028]+/i, (m, inner) => link('link', m[0], shortUrl(m[0]), inner), 'word']],
};
RULES.H = RULES.h;
const URL_TAIL = /[\].,;:!?*_~)]$/;
export function shortUrl(url: string): string {
	const t = url.replace(/^(https?:\/\/(www\.)?|mailto:)/i, '').replace(/\/$/, '');
	return t.length > 44 ? `${t.slice(0, 42)}…` : t;
}
function link(type: 'link' | 'image', href: string, label: string, inner: (t: string) => Inline[]): Inline {
	const url = safeLink(href);
	const children: Inline[] = /^https?:/i.test(label) ? [{ type: 'text', text: shortUrl(label) }] : type === 'link' && !/^[\w./-]+…?$/.test(label) ? inner(label) : [{ type: 'text', text: label || 'Gambar' }];
	return url ? { type, href: url, text: label, children } : { type: 'em', children };
}

export function parseInline(text: string, depth = 0): Inline[] {
	const out: Inline[] = [];
	const say = (t: string) => {
		const last = out[out.length - 1];
		if (!t) return;
		if (last?.type === 'text') last.text += t;
		else out.push({ type: 'text', text: t });
	};
	const inner = (t: string): Inline[] => (depth < 5 ? parseInline(t, depth + 1) : [{ type: 'text', text: t }]);
	let i = 0;
	next: while (i < text.length) {
		const c = text[i];
		if (c === '\n' || c === '\u2028') {
			out.push({ type: 'br' });
			i++;
			continue;
		}
		const before = i ? text[i - 1] : '';
		for (const [re, make, edge] of RULES[c] ?? []) {
			if (edge && WORD.test(before)) continue;
			if (edge === 'star' && before === '*') continue;
			const m = re.exec(text.slice(i));
			if (!m) continue;
			if (/^https?:/i.test(m[0])) {
				// Titik di akhir kalimat bukan bagian alamat; kurung tutup ikut bila ada pembukanya
				while (URL_TAIL.test(m[0]) && !(m[0].endsWith(')') && m[0].split('(').length >= m[0].split(')').length)) m[0] = m[0].slice(0, -1);
			}
			const found = make(m, inner);
			if (!found) continue;
			if (found.type === 'text') say(found.text);
			else out.push(found);
			i += m[0].length;
			continue next;
		}
		// Penanda tebal yang tidak berpasangan (jawaban terpotong) dibuang, bukan ditampilkan
		if (c === '*' && text[i + 1] === '*' && !(before === ' ' && text[i + 2] === ' ')) {
			i += 2;
			continue;
		}
		say(c);
		i++;
	}
	return out;
}
