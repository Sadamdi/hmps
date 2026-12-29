/** Nilai dasar lapisan data: ID dokumen, penyandian ke JSON, perbandingan, dan akses jalur bertitik. */
import { randomBytes } from 'crypto';

const HEX24 = /^[0-9a-fA-F]{24}$/;
const PROCESS_PART = randomBytes(5).toString('hex');
let counter = randomBytes(3).readUIntBE(0, 3);

export class InvalidIdError extends Error {
	constructor(value: unknown) {
		super(`ID tidak valid: ${String(value).slice(0, 60)}`);
		this.name = 'CastError';
		(this as any).path = '_id';
		(this as any).value = value;
	}
}

/** ID dokumen 24 heksadesimal: 4 byte waktu, 5 byte proses, 3 byte urutan. */
export class ObjectId {
	readonly hex: string;

	constructor(value?: unknown) {
		if (value === undefined || value === null) {
			counter = (counter + 1) & 0xffffff;
			const time = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
			this.hex = time + PROCESS_PART + counter.toString(16).padStart(6, '0');
			return;
		}
		const text = value instanceof ObjectId ? value.hex : String(value);
		if (!HEX24.test(text)) throw new InvalidIdError(value);
		this.hex = text.toLowerCase();
	}

	static isValid(value: unknown): boolean {
		if (value instanceof ObjectId) return true;
		return typeof value === 'string' && HEX24.test(value);
	}

	static createFromHexString(hex: string): ObjectId {
		return new ObjectId(hex);
	}

	/** ID terkecil untuk waktu tertentu (dipakai untuk rentang waktu berdasarkan ID). */
	static createFromTime(seconds: number): ObjectId {
		return new ObjectId(Math.floor(seconds).toString(16).padStart(8, '0') + '0'.repeat(16));
	}

	/** Dokumen hasil `populate` dan ID biasa sama-sama punya `_id`. */
	get _id(): this {
		return this;
	}

	get id(): string {
		return this.hex;
	}

	toString(): string {
		return this.hex;
	}

	toHexString(): string {
		return this.hex;
	}

	toJSON(): string {
		return this.hex;
	}

	valueOf(): string {
		return this.hex;
	}

	equals(other: unknown): boolean {
		if (other === undefined || other === null) return false;
		const text = String((other as any)?._id ?? other);
		return text.toLowerCase() === this.hex;
	}

	getTimestamp(): Date {
		return new Date(parseInt(this.hex.slice(0, 8), 16) * 1000);
	}

	[Symbol.for('nodejs.util.inspect.custom')](): string {
		return `ObjectId('${this.hex}')`;
	}
}

export function isPlainObject(value: unknown): value is Record<string, any> {
	if (value === null || typeof value !== 'object') return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

// ── Penyandian ──
// Tanggal dan ID diberi penanda supaya tipenya tetap sama saat dibaca lagi, juga di kolom bebas.

export function encode(value: any): any {
	if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return undefined;
	if (value === null || typeof value === 'string' || typeof value === 'boolean') return typeof value === 'string' ? cleanText(value) : value;
	if (typeof value === 'number') return Number.isFinite(value) ? value : null;
	if (typeof value === 'bigint') return Number(value);
	if (value instanceof ObjectId) return { $oid: value.hex };
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : { $date: value.toISOString() };
	if (Buffer.isBuffer(value)) return { $bin: value.toString('base64') };
	if (value instanceof RegExp) return { $re: [value.source, value.flags] };
	if (Array.isArray(value)) return value.map((v) => encode(v) ?? null);
	if (value instanceof Map) return encode(Object.fromEntries(value));
	if (typeof value.toObject === 'function') return encode(value.toObject());
	const out: Record<string, any> = {};
	for (const key of Object.keys(value)) {
		const v = encode(value[key]);
		if (v !== undefined) out[cleanText(key)] = v;
	}
	return out;
}

/** PostgreSQL menolak karakter NUL di dalam teks. */
function cleanText(text: string): string {
	return text.includes('\u0000') ? text.replace(/\u0000/g, '') : text;
}

export function decode(value: any): any {
	if (value === null || typeof value !== 'object') return value;
	if (Array.isArray(value)) {
		for (let i = 0; i < value.length; i++) value[i] = decode(value[i]);
		return value;
	}
	const keys = Object.keys(value);
	if (keys.length === 1) {
		const v = value[keys[0]];
		if (keys[0] === '$oid' && typeof v === 'string') return new ObjectId(v);
		if (keys[0] === '$date' && typeof v === 'string') return new Date(v);
		if (keys[0] === '$bin' && typeof v === 'string') return Buffer.from(v, 'base64');
		if (keys[0] === '$re' && Array.isArray(v)) return new RegExp(v[0], v[1]);
	}
	for (const key of keys) value[key] = decode(value[key]);
	return value;
}

export function clone<T>(value: T): T {
	if (value === null || typeof value !== 'object') return value;
	if (value instanceof ObjectId || value instanceof RegExp || Buffer.isBuffer(value)) return value;
	if (value instanceof Date) return new Date(value.getTime()) as any;
	if (Array.isArray(value)) return value.map((v) => clone(v)) as any;
	if (value instanceof Map) return new Map(Array.from(value, ([k, v]) => [k, clone(v)])) as any;
	if (typeof (value as any).toObject === 'function') return (value as any).toObject();
	const out: any = {};
	for (const key of Object.keys(value)) out[key] = clone((value as any)[key]);
	return out;
}

// ── Perbandingan ──

function rank(value: unknown): number {
	if (value === undefined || value === null) return 1;
	if (typeof value === 'number' || typeof value === 'bigint') return 2;
	if (typeof value === 'string') return 3;
	if (value instanceof ObjectId) return 7;
	if (typeof value === 'boolean') return 8;
	if (value instanceof Date) return 9;
	if (value instanceof RegExp) return 10;
	if (Buffer.isBuffer(value)) return 6;
	if (Array.isArray(value)) return 5;
	return 4;
}

export const sameKind = (a: unknown, b: unknown) => rank(a) === rank(b);

const order = (a: any, b: any) => (a < b ? -1 : a > b ? 1 : 0);

/** Urutan teks per titik kode, sama dengan collation "C" di PostgreSQL. */
function compareText(a: string, b: string): number {
	if (a === b) return 0;
	return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

export function compare(a: any, b: any): number {
	const ra = rank(a);
	const rb = rank(b);
	if (ra !== rb) return ra - rb;
	switch (ra) {
		case 1:
			return 0;
		case 3:
			return compareText(a, b);
		case 5: {
			for (let i = 0; i < Math.min(a.length, b.length); i++) {
				const c = compare(a[i], b[i]);
				if (c) return c;
			}
			return a.length - b.length;
		}
		case 4: {
			const ka = Object.keys(a);
			const kb = Object.keys(b);
			for (let i = 0; i < Math.min(ka.length, kb.length); i++) {
				const c = compareText(ka[i], kb[i]) || compare(a[ka[i]], b[kb[i]]);
				if (c) return c;
			}
			return ka.length - kb.length;
		}
		case 6:
			return Buffer.compare(a, b);
		case 7:
			return order(a.hex, b.hex);
		case 9:
			return a.getTime() - b.getTime();
		case 10:
			return order(String(a), String(b));
		default:
			return order(a, b);
	}
}

export function isEqual(a: any, b: any): boolean {
	return compare(a, b) === 0;
}

/** Kunci teks yang sama untuk nilai yang sama; dipakai untuk pengelompokan. */
export function keyOf(value: any): string {
	return value === undefined ? 'null' : JSON.stringify(encode(value));
}

// ── Jalur bertitik ──

export const splitPath = (path: string): string[] => path.split('.');

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

export function assertSafePath(parts: string[]): void {
	for (const part of parts) if (FORBIDDEN.has(part)) throw new Error('Nama kolom tidak diizinkan');
}

/** Ambil nilai tanpa menembus isi array (kecuali indeks angka). */
export function getPath(target: any, parts: string[]): any {
	let current = target;
	for (const part of parts) {
		if (current === null || current === undefined || typeof current !== 'object') return undefined;
		current = current[part];
	}
	return current;
}

export function setPath(target: any, parts: string[], value: any): void {
	assertSafePath(parts);
	let current = target;
	for (let i = 0; i < parts.length - 1; i++) {
		const next = current[parts[i]];
		if (next === null || next === undefined || typeof next !== 'object') current[parts[i]] = {};
		current = current[parts[i]];
	}
	const last = parts[parts.length - 1];
	if (Array.isArray(current) && /^\d+$/.test(last)) while (current.length < Number(last)) current.push(null);
	current[last] = value;
}

export function unsetPath(target: any, parts: string[]): void {
	const parent = getPath(target, parts.slice(0, -1));
	if (parent === null || parent === undefined || typeof parent !== 'object') return;
	const last = parts[parts.length - 1];
	if (Array.isArray(parent)) {
		if (Number(last) < parent.length) parent[Number(last)] = null;
	} else delete parent[last];
}
