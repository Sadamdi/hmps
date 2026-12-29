/** Penerapan operator pembaruan pada dokumen di memori. Dipanggil saat barisnya sedang dikunci. */
import { evaluate } from './aggregate';
import { matchItem, matchedIndex, matches, type Filter } from './match';
import { assertSafePath, clone, compare, getPath, isEqual, isPlainObject, setPath, splitPath, unsetPath } from './values';

export interface UpdateContext {
	filter?: Filter;
	arrayFilters?: Filter[];
	isInsert?: boolean;
}

export const isOperatorUpdate = (update: any): boolean => isPlainObject(update) && Object.keys(update).some((k) => k.startsWith('$'));

/** Ubah `a.$.b`, `a.$[].b`, dan `a.$[c].b` menjadi jalur dengan indeks nyata. */
function expandPath(doc: any, path: string, ctx: UpdateContext): string[][] {
	const parts = splitPath(path);
	assertSafePath(parts);
	let paths: string[][] = [[]];
	for (const part of parts) {
		if (part === '$') {
			paths = paths.map((p) => {
				const index = matchedIndex(doc, ctx.filter || {}, p.join('.'));
				if (index < 0) throw new Error(`Posisi array tidak ditemukan untuk ${path}`);
				return [...p, String(index)];
			});
		} else if (part.startsWith('$[')) {
			const name = part.slice(2, -1);
			paths = paths.flatMap((p) => {
				const list = getPath(doc, p);
				if (!Array.isArray(list)) return [];
				return list.flatMap((item, i) => (!name || arrayFilterMatches(item, name, ctx.arrayFilters || []) ? [[...p, String(i)]] : []));
			});
		} else paths = paths.map((p) => [...p, part]);
	}
	return paths;
}

function arrayFilterMatches(item: any, name: string, filters: Filter[]): boolean {
	const own = filters.filter((f) => Object.keys(f).some((k) => k === name || k.startsWith(`${name}.`)));
	if (own.length === 0) throw new Error(`arrayFilters untuk "${name}" tidak ada`);
	return own.every((f) => matches({ [name]: item }, f));
}

function sortItems(list: any[], spec: any): void {
	if (typeof spec === 'number') {
		list.sort((a, b) => compare(a, b) * spec);
		return;
	}
	list.sort((a, b) => {
		for (const key of Object.keys(spec)) {
			const c = compare(getPath(a, splitPath(key)), getPath(b, splitPath(key)));
			if (c) return c * spec[key];
		}
		return 0;
	});
}

const eachOf = (arg: any): any[] => (isPlainObject(arg) && Array.isArray(arg.$each) ? arg.$each : [arg]);

function listAt(doc: any, parts: string[], op: string): any[] {
	const current = getPath(doc, parts);
	if (current === undefined || current === null) {
		setPath(doc, parts, []);
		return getPath(doc, parts);
	}
	if (!Array.isArray(current)) throw new Error(`${op} hanya untuk array: ${parts.join('.')}`);
	return current;
}

function numberAt(doc: any, parts: string[], op: string): number {
	const current = getPath(doc, parts);
	if (current === undefined) return 0;
	if (typeof current !== 'number') throw new Error(`${op} hanya untuk angka: ${parts.join('.')}`);
	return current;
}

/** Pembaruan berbentuk pipeline: nilainya dihitung dari isi dokumen itu sendiri. */
function applyPipeline(doc: any, stages: any[]): void {
	for (const stage of stages) {
		const op = Object.keys(stage)[0];
		if (op === '$set' || op === '$addFields') {
			const before = clone(doc);
			for (const path of Object.keys(stage[op])) {
				const parts = splitPath(path);
				assertSafePath(parts);
				const value = evaluate(stage[op][path], before);
				if (value !== undefined) setPath(doc, parts, value);
			}
		} else if (op === '$unset') {
			for (const path of ([] as string[]).concat(stage[op])) unsetPath(doc, splitPath(path));
		} else throw new Error(`Tahap pembaruan tidak didukung: ${op}`);
	}
}

export function applyUpdate(doc: any, update: any, ctx: UpdateContext = {}): void {
	if (Array.isArray(update)) return applyPipeline(doc, update);
	for (const op of Object.keys(update)) {
		const fields = update[op];
		if (op === '$setOnInsert' && !ctx.isInsert) continue;
		if (!fields) continue;
		for (const path of Object.keys(fields)) {
			const arg = fields[path];
			for (const parts of expandPath(doc, path, ctx)) applyOne(doc, op, parts, arg);
		}
	}
}

function applyOne(doc: any, op: string, parts: string[], arg: any): void {
	switch (op) {
		case '$set':
		case '$setOnInsert':
			if (arg !== undefined) setPath(doc, parts, clone(arg));
			return;
		case '$unset':
			unsetPath(doc, parts);
			return;
		case '$inc':
			if (typeof arg !== 'number') throw new Error('$inc membutuhkan angka');
			setPath(doc, parts, numberAt(doc, parts, op) + arg);
			return;
		case '$mul':
			setPath(doc, parts, numberAt(doc, parts, op) * arg);
			return;
		case '$min':
		case '$max': {
			const current = getPath(doc, parts);
			const c = compare(arg, current);
			if (current === undefined || (op === '$min' ? c < 0 : c > 0)) setPath(doc, parts, clone(arg));
			return;
		}
		case '$push': {
			const list = listAt(doc, parts, op);
			const items = eachOf(arg).map((v) => clone(v));
			const position = isPlainObject(arg) && Array.isArray(arg.$each) && typeof arg.$position === 'number' ? arg.$position : list.length;
			list.splice(position, 0, ...items);
			if (isPlainObject(arg) && Array.isArray(arg.$each)) {
				if (arg.$sort !== undefined) sortItems(list, arg.$sort);
				if (typeof arg.$slice === 'number') {
					const kept = arg.$slice === 0 ? [] : arg.$slice < 0 ? list.slice(arg.$slice) : list.slice(0, arg.$slice);
					list.splice(0, list.length, ...kept);
				}
			}
			return;
		}
		case '$addToSet': {
			const list = listAt(doc, parts, op);
			for (const item of eachOf(arg)) if (!list.some((v) => isEqual(v, item))) list.push(clone(item));
			return;
		}
		case '$pull': {
			const list = getPath(doc, parts);
			if (list === undefined || list === null) return;
			if (!Array.isArray(list)) throw new Error(`$pull hanya untuk array: ${parts.join('.')}`);
			const drop = (item: any) => (isPlainObject(arg) ? matchItem(item, arg) : arg instanceof RegExp ? typeof item === 'string' && arg.test(item) : isEqual(item, arg));
			const kept = list.filter((item) => !drop(item));
			list.splice(0, list.length, ...kept);
			return;
		}
		case '$pullAll': {
			const list = getPath(doc, parts);
			if (!Array.isArray(list)) return;
			const kept = list.filter((item) => !arg.some((a: any) => isEqual(a, item)));
			list.splice(0, list.length, ...kept);
			return;
		}
		case '$pop': {
			const list = getPath(doc, parts);
			if (Array.isArray(list)) arg === -1 ? list.shift() : list.pop();
			return;
		}
		case '$rename': {
			const value = getPath(doc, parts);
			if (value === undefined) return;
			unsetPath(doc, parts);
			setPath(doc, splitPath(arg), value);
			return;
		}
		case '$currentDate':
			setPath(doc, parts, new Date());
			return;
		default:
			throw new Error(`Operator pembaruan tidak didukung: ${op}`);
	}
}

/** Dokumen awal untuk upsert: ambil nilai pasti dari filter. */
export function seedFromFilter(filter: Filter): any {
	const doc: any = {};
	const collect = (f: Filter) => {
		for (const key of Object.keys(f || {})) {
			const v = f[key];
			if (key === '$and') v.forEach(collect);
			else if (key.startsWith('$') || v === undefined || v instanceof RegExp) continue;
			else if (isPlainObject(v) && Object.keys(v).some((k) => k.startsWith('$'))) {
				if ('$eq' in v) setPath(doc, splitPath(key), clone(v.$eq));
			} else setPath(doc, splitPath(key), clone(v));
		}
	};
	collect(filter);
	return doc;
}
