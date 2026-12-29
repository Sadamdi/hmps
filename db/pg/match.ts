/** Pencocokan filter terhadap dokumen di memori. Ini acuan makna filter; SQL hanya mempersempit baris. */
import { ObjectId, compare, isEqual, isPlainObject, sameKind, splitPath } from './values';

export type Filter = Record<string, any>;

const isOperatorObject = (v: unknown): v is Record<string, any> =>
	isPlainObject(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => k.startsWith('$'));

/** Semua nilai di ujung jalur. Array di tengah jalur ditembus; `undefined` berarti tidak ada. */
export function valuesAt(doc: any, parts: string[], from = 0): any[] {
	if (from === parts.length) return [doc];
	if (doc === null || doc === undefined || typeof doc !== 'object' || doc instanceof ObjectId || doc instanceof Date) return [undefined];
	if (Array.isArray(doc)) {
		const out: any[] = [];
		if (/^\d+$/.test(parts[from])) {
			const item = doc[Number(parts[from])];
			if (item !== undefined) out.push(...valuesAt(item, parts, from + 1));
		}
		for (const item of doc) if (isPlainObject(item)) out.push(...valuesAt(item, parts, from));
		return out;
	}
	return valuesAt(doc[parts[from]], parts, from + 1);
}

/** Nilai itu sendiri, ditambah isinya bila berupa array. */
const withItems = (values: any[]): any[] => {
	const out: any[] = [];
	for (const v of values) {
		out.push(v);
		if (Array.isArray(v)) out.push(...v);
	}
	return out;
};

function toRegex(source: any, options?: string): RegExp {
	if (source instanceof RegExp) {
		const flags = new Set((options ?? source.flags).split('').filter((f) => 'imsu'.includes(f)));
		return new RegExp(source.source, Array.from(flags).join(''));
	}
	return new RegExp(String(source), (options || '').split('').filter((f) => 'imsu'.includes(f)).join(''));
}

const equalsAny = (values: any[], expected: any): boolean => {
	if (expected instanceof RegExp) {
		const re = toRegex(expected);
		return withItems(values).some((v) => typeof v === 'string' && re.test(v));
	}
	if (expected === null || expected === undefined) return values.length === 0 ? false : withItems(values).some((v) => v === null || v === undefined);
	return withItems(values).some((v) => sameKind(v, expected) && isEqual(v, expected));
};

const TYPE_CHECK: Record<string, (v: any) => boolean> = {
	string: (v) => typeof v === 'string',
	number: (v) => typeof v === 'number',
	bool: (v) => typeof v === 'boolean',
	date: (v) => v instanceof Date,
	objectId: (v) => v instanceof ObjectId,
	array: (v) => Array.isArray(v),
	object: (v) => isPlainObject(v),
	null: (v) => v === null,
};
const TYPE_NUMBERS: Record<number, string> = { 1: 'number', 2: 'string', 3: 'object', 4: 'array', 7: 'objectId', 8: 'bool', 9: 'date', 10: 'null', 16: 'number', 18: 'number' };

function testOperators(values: any[], ops: Record<string, any>): boolean {
	for (const op of Object.keys(ops)) {
		const arg = ops[op];
		switch (op) {
			case '$eq':
				if (!equalsAny(values, arg)) return false;
				break;
			case '$ne':
				if (equalsAny(values, arg)) return false;
				break;
			case '$in':
				if (!Array.isArray(arg)) throw new Error('$in membutuhkan array');
				if (!arg.some((a) => equalsAny(values, a))) return false;
				break;
			case '$nin':
				if (!Array.isArray(arg)) throw new Error('$nin membutuhkan array');
				if (arg.some((a) => equalsAny(values, a))) return false;
				break;
			case '$gt':
			case '$gte':
			case '$lt':
			case '$lte': {
				const ok = withItems(values).some((v) => {
					if (!sameKind(v, arg)) return false;
					const c = compare(v, arg);
					return op === '$gt' ? c > 0 : op === '$gte' ? c >= 0 : op === '$lt' ? c < 0 : c <= 0;
				});
				if (!ok) return false;
				break;
			}
			case '$exists':
				if (values.some((v) => v !== undefined) !== !!arg) return false;
				break;
			case '$regex': {
				const re = toRegex(arg, ops.$options);
				if (!withItems(values).some((v) => typeof v === 'string' && re.test(v))) return false;
				break;
			}
			case '$options':
				break;
			case '$not':
				if (arg instanceof RegExp ? equalsAny(values, arg) : testOperators(values, arg)) return false;
				break;
			case '$size':
				if (!values.some((v) => Array.isArray(v) && v.length === arg)) return false;
				break;
			case '$all':
				if (!Array.isArray(arg) || arg.length === 0) return false;
				if (!arg.every((a) => (isPlainObject(a) && a.$elemMatch ? testOperators(values, a) : equalsAny(values, a)))) return false;
				break;
			case '$elemMatch':
				if (!values.some((v) => Array.isArray(v) && v.some((item) => matchItem(item, arg)))) return false;
				break;
			case '$type': {
				const types = (Array.isArray(arg) ? arg : [arg]).map((t) => (typeof t === 'number' ? TYPE_NUMBERS[t] : t === 'int' || t === 'double' || t === 'long' ? 'number' : t));
				if (!withItems(values).some((v) => types.some((t) => TYPE_CHECK[t]?.(v)))) return false;
				break;
			}
			case '$mod':
				if (!withItems(values).some((v) => typeof v === 'number' && Math.trunc(v) % arg[0] === arg[1])) return false;
				break;
			default:
				throw new Error(`Operator filter tidak didukung: ${op}`);
		}
	}
	return true;
}

/** Satu elemen array terhadap isi `$elemMatch`: kumpulan operator nilai, atau filter dokumen. */
export function matchItem(item: any, condition: any): boolean {
	const keys = Object.keys(condition);
	const isValueTest = keys.length > 0 && keys.every((k) => k.startsWith('$') && !['$and', '$or', '$nor'].includes(k));
	if (isValueTest) return testOperators([item], condition);
	return isPlainObject(item) && matches(item, condition);
}

/** `$expr` disuntikkan dari modul agregasi agar tidak saling impor. */
let evaluateExpr: ((expr: any, doc: any) => any) | null = null;
export const setExprEvaluator = (fn: (expr: any, doc: any) => any) => {
	evaluateExpr = fn;
};

export function matches(doc: any, filter: Filter | null | undefined): boolean {
	if (!filter) return true;
	for (const key of Object.keys(filter)) {
		const condition = filter[key];
		if (key === '$and') {
			if (!condition.every((f: Filter) => matches(doc, f))) return false;
		} else if (key === '$or') {
			if (!condition.some((f: Filter) => matches(doc, f))) return false;
		} else if (key === '$nor') {
			if (condition.some((f: Filter) => matches(doc, f))) return false;
		} else if (key === '$expr') {
			if (!evaluateExpr?.(condition, doc)) return false;
		} else if (key === '$comment') {
			continue;
		} else if (key.startsWith('$')) {
			throw new Error(`Operator filter tidak didukung: ${key}`);
		} else {
			const values = valuesAt(doc, splitPath(key));
			if (isOperatorObject(condition)) {
				if (!testOperators(values, condition)) return false;
			} else if (!equalsAny(values, condition)) return false;
		}
	}
	return true;
}

/** Indeks elemen array yang membuat filter cocok; dipakai penanda posisi `$` pada pembaruan. */
export function matchedIndex(doc: any, filter: Filter, arrayPath: string): number {
	const list = valuesAt(doc, splitPath(arrayPath)).find((v) => Array.isArray(v)) as any[] | undefined;
	if (!list) return -1;
	const tests: ((item: any) => boolean)[] = [];
	const collect = (f: Filter) => {
		for (const key of Object.keys(f)) {
			const condition = f[key];
			if (key === '$and' || key === '$or') condition.forEach(collect);
			else if (key === arrayPath) {
				if (isPlainObject(condition) && condition.$elemMatch) tests.push((item) => matchItem(item, condition.$elemMatch));
				else tests.push((item) => matches({ v: item }, { v: condition }));
			} else if (key.startsWith(`${arrayPath}.`)) {
				const rest = key.slice(arrayPath.length + 1);
				tests.push((item) => matches(item, { [rest]: condition }));
			}
		}
	};
	collect(filter);
	if (tests.length === 0) return -1;
	const all = list.findIndex((item) => tests.every((t) => t(item)));
	return all >= 0 ? all : list.findIndex((item) => tests.some((t) => t(item)));
}
