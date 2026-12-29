/**
 * Pola teks yang artinya pasti sama di JavaScript dan PostgreSQL: huruf ASCII, angka, tanda baca,
 * `.`, `^` di awal, `$` di akhir, kelompok, pilihan, dan `* + ?`. Selain itu `null` (diperiksa di memori).
 */
export function sqlRegex(source: string, flags: string): string | null {
	if (/[^gi]/.test(flags)) return null;
	const anyCase = flags.includes('i');
	let out = '';
	let depth = 0;
	/** Ada sesuatu di depan yang boleh diulang */
	let atom = false;
	for (let i = 0; i < source.length; i++) {
		const c = source[i];
		if (/[A-Za-z]/.test(c)) {
			out += anyCase ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c;
			atom = true;
		} else if (/[0-9 _\-/,:;=&%@#~!'"<>]/.test(c)) {
			out += c;
			atom = true;
		} else if (c === '\\') {
			const next = source[++i];
			if (!next || !/[/.\-*+?^${}()|[\]\\]/.test(next)) return null;
			out += /[/-]/.test(next) ? next : `\\${next}`;
			atom = true;
		} else if (c === '.') {
			// `.` di JavaScript tidak mencakup ganti baris
			out += '[^\\n\\r\\u2028\\u2029]';
			atom = true;
		} else if (c === '^' && i === 0) out += c;
		else if (c === '$' && i === source.length - 1) out += c;
		else if (c === '(') {
			if (source[i + 1] === '?') return null;
			out += c;
			depth++;
			atom = false;
		} else if (c === ')') {
			if (--depth < 0) return null;
			out += c;
			atom = true;
		} else if (c === '|') {
			out += c;
			atom = false;
		} else if ('*+?'.includes(c)) {
			if (!atom) return null;
			out += c;
			atom = false;
		} else return null;
	}
	return depth === 0 && out ? out : null;
}
