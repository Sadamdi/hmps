/**
 * Teks Visi & Misi disimpan sebagai HTML editor dengan kerangka "VISI MISI / - VISI / - MISI / * poin".
 * Dipakai halaman publik dan pratinjau dashboard agar tag HTML dan penanda tidak tampil mentah.
 */
export interface VisionMissionParts {
	visi: string;
	misi: string[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

function htmlToText(html: string): string {
	return html
		.replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/tr)\b[^>]*>/gi, '\n')
		.replace(/<[^>]*>/g, '')
		.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
			if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all;
			const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
			return code <= 0x10ffff ? String.fromCodePoint(code) : all;
		})
		.replace(/[^\S\n]+/g, ' ');
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function parseVisionMission(html: string): VisionMissionParts {
	const text = htmlToText(html || '').trim().replace(/^VISI\s*(&|DAN)?\s*MISI\b\s*:?/i, '');
	// Penanda misi: "- MISI" di mana saja, atau baris yang hanya berisi "MISI".
	const marker = /(^|\s)[-–—]\s*MISI\b\s*:?|(^|\n)\s*MISI\s*:?\s*(?=\n)/i.exec(text);
	const head = marker ? text.slice(0, marker.index) : text;
	const tail = marker ? text.slice(marker.index + marker[0].length) : '';
	const visi = clean(head.replace(/^\s*[-–—]?\s*VISI\b\s*:?/i, ''));
	const misi = tail
		.split(/\n|(?:^|\s)[*•]\s+/)
		.map((item) => clean(item.replace(/^\s*(?:[*•\-–—]|\d{1,2}[.)])\s*/, '')))
		.filter(Boolean);
	return { visi, misi };
}
