/** Cara membaca satu jalur dokumen dari SQL. */

export type FieldKind = 'string' | 'number' | 'boolean' | 'date' | 'id';

/** Jalur yang pasti bernilai tunggal, dari skema. Hanya jalur ini yang boleh disaring SQL. */
export class FieldKinds extends Map<string, FieldKind> {
	/** Jalur yang disalin ke kolom tersendiri agar penghitungan besar tidak membaca seluruh dokumen */
	stored = new Set<string>();
}

export const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;
export const literal = (text: string) => `'${text.replace(/'/g, "''")}'`;
export const SAFE_PATH = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)*$/;

const holder = (kind: FieldKind) => (kind === 'date' ? ',$date' : kind === 'id' ? ',$oid' : '');

export const storedName = (path: string) => `f_${path.replace(/\./g, '_').toLowerCase()}`;

/** Ambil langsung dari dokumen. */
export function extractSql(path: string, kind: FieldKind): string {
	const at = literal(`{${path.split('.').join(',')}${holder(kind)}}`);
	return kind === 'number' ? `public.doc_number(doc, ${at})` : `(doc #>> ${at})`;
}

/** Ambil dari kolom tersendiri bila ada. */
export function fieldSql(path: string, kind: FieldKind, kinds?: FieldKinds): string {
	return kinds?.stored.has(path) ? ident(storedName(path)) : extractSql(path, kind);
}
