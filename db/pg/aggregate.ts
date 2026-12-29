/** Agregasi di memori atas baris yang sudah disaring SQL. */
import { matches, setExprEvaluator } from './match';
import { ObjectId, clone, compare, getPath, isEqual, isPlainObject, keyOf, setPath, splitPath, unsetPath } from './values';

type Vars = Record<string, any>;

/** Jalur pada ekspresi: array di tengah jalur menghasilkan array nilai. */
function fieldValue(doc: any, parts: string[]): any {
	let current = doc;
	for (let i = 0; i < parts.length; i++) {
		if (current === null || current === undefined) return undefined;
		if (Array.isArray(current)) {
			const rest = parts.slice(i);
			return current.map((item) => fieldValue(item, rest)).filter((v) => v !== undefined);
		}
		if (typeof current !== 'object') return undefined;
		current = current[parts[i]];
	}
	return current;
}

const truthy = (v: any) => !(v === undefined || v === null || v === false || v === 0);

/** Bagian tanggal pada zona waktu tertentu (nama IANA atau selisih seperti +07:00). */
function dateParts(value: any, timezone?: string) {
	const date = value instanceof ObjectId ? value.getTimestamp() : new Date(value);
	let shifted = date;
	const offset = /^([+-])(\d{2}):?(\d{2})?$/.exec(timezone || '');
	if (offset) {
		const minutes = (Number(offset[2]) * 60 + Number(offset[3] || 0)) * (offset[1] === '-' ? -1 : 1);
		shifted = new Date(date.getTime() + minutes * 60_000);
	} else if (timezone && !['UTC', 'GMT', 'Z'].includes(timezone)) {
		const p = Object.fromEntries(
			new Intl.DateTimeFormat('en-US', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
				.formatToParts(date)
				.map((x) => [x.type, x.value]),
		);
		shifted = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second), date.getUTCMilliseconds()));
	}
	return { shifted, shift: shifted.getTime() - date.getTime() };
}

function formatDate(value: any, format: string, timezone?: string): string {
	const { shifted: d } = dateParts(value, timezone);
	const pad = (n: number, size = 2) => String(n).padStart(size, '0');
	const map: Record<string, string> = {
		Y: pad(d.getUTCFullYear(), 4),
		m: pad(d.getUTCMonth() + 1),
		d: pad(d.getUTCDate()),
		H: pad(d.getUTCHours()),
		M: pad(d.getUTCMinutes()),
		S: pad(d.getUTCSeconds()),
		L: pad(d.getUTCMilliseconds(), 3),
		'%': '%',
	};
	return format.replace(/%([YmdHMSL%])/g, (_, c) => map[c]);
}

function truncDate(value: any, unit: string, binSize: number, timezone?: string): Date {
	const { shifted: d, shift } = dateParts(value, timezone);
	const [y, m, day, h, min, s] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
	let ms: number;
	if (unit === 'year') ms = Date.UTC(y - (y % binSize), 0);
	else if (unit === 'month') ms = Date.UTC(y, m - (m % binSize));
	else if (unit === 'week') ms = Date.UTC(y, m, day - d.getUTCDay());
	else {
		const size = { day: 86_400_000, hour: 3_600_000, minute: 60_000, second: 1000 }[unit];
		if (!size) throw new Error(`Satuan waktu tidak didukung: ${unit}`);
		const exact = Date.UTC(y, m, day, h, min, s);
		const origin = Date.UTC(2000, 0, 1);
		ms = origin + Math.floor((exact - origin) / (size * binSize)) * size * binSize;
	}
	return new Date(ms - shift);
}

export function evaluate(expr: any, doc: any, vars: Vars = {}): any {
	if (typeof expr === 'string') {
		if (expr.startsWith('$$')) {
			const [name, ...rest] = splitPath(expr.slice(2));
			const base = name === 'ROOT' || name === 'CURRENT' ? doc : name === 'NOW' ? new Date() : vars[name];
			return fieldValue(base, rest);
		}
		return expr.startsWith('$') ? fieldValue(doc, splitPath(expr.slice(1))) : expr;
	}
	if (Array.isArray(expr)) return expr.map((e) => evaluate(e, doc, vars) ?? null);
	if (!isPlainObject(expr)) return expr;
	const keys = Object.keys(expr);
	if (keys.length === 1 && keys[0].startsWith('$')) return operator(keys[0], expr[keys[0]], doc, vars);
	const out: any = {};
	for (const key of keys) {
		const v = evaluate(expr[key], doc, vars);
		if (v !== undefined) out[key] = v;
	}
	return out;
}

const numbers = (list: any[]): number[] => list.filter((v) => typeof v === 'number');

function operator(op: string, arg: any, doc: any, vars: Vars): any {
	const ev = (e: any) => evaluate(e, doc, vars);
	const list = (): any[] => (Array.isArray(arg) ? arg.map(ev) : [ev(arg)]);
	const datePart = (pick: (d: Date) => number) => {
		const hasOptions = isPlainObject(arg) && 'date' in arg;
		const value = ev(hasOptions ? arg.date : Array.isArray(arg) ? arg[0] : arg);
		if (value === null || value === undefined) return null;
		return pick(dateParts(value, hasOptions ? ev(arg.timezone) : undefined).shifted);
	};
	switch (op) {
		case '$literal':
			return arg;
		case '$eq':
		case '$ne':
		case '$gt':
		case '$gte':
		case '$lt':
		case '$lte': {
			const [a, b] = list();
			const c = compare(a, b);
			return { $eq: c === 0, $ne: c !== 0, $gt: c > 0, $gte: c >= 0, $lt: c < 0, $lte: c <= 0 }[op];
		}
		case '$and':
			return list().every(truthy);
		case '$or':
			return list().some(truthy);
		case '$not':
			return !truthy(list()[0]);
		case '$cond': {
			const [test, yes, no] = Array.isArray(arg) ? arg : [arg.if, arg.then, arg.else];
			return truthy(ev(test)) ? ev(yes) : ev(no);
		}
		case '$ifNull': {
			const values = list();
			return values.find((v) => v !== null && v !== undefined) ?? values[values.length - 1];
		}
		case '$switch': {
			for (const b of arg.branches) if (truthy(ev(b.case))) return ev(b.then);
			return ev(arg.default);
		}
		case '$add': {
			const values = list();
			if (values.some((v) => v === null || v === undefined)) return null;
			const date = values.find((v) => v instanceof Date) as Date | undefined;
			const total = values.reduce((s, v) => s + (v instanceof Date ? v.getTime() : v), 0);
			return date ? new Date(total) : total;
		}
		case '$subtract': {
			const [a, b] = list();
			if (a === null || a === undefined || b === null || b === undefined) return null;
			return a instanceof Date && !(b instanceof Date) ? new Date(a.getTime() - b) : Number(a) - Number(b);
		}
		case '$multiply':
			return list().reduce((s, v) => (s === null || v === null || v === undefined ? null : s * v), 1);
		case '$divide': {
			const [a, b] = list();
			return a === null || a === undefined || b === null || b === undefined ? null : a / b;
		}
		case '$mod': {
			const [a, b] = list();
			return a === null || a === undefined ? null : Number(a) % b;
		}
		case '$floor':
		case '$ceil':
		case '$abs': {
			const v = list()[0];
			return v === null || v === undefined ? null : op === '$floor' ? Math.floor(v) : op === '$ceil' ? Math.ceil(v) : Math.abs(v);
		}
		case '$round': {
			const [v, places = 0] = list();
			if (v === null || v === undefined) return null;
			const f = 10 ** places;
			const scaled = v * f;
			const base = Math.floor(scaled);
			const diff = scaled - base;
			return (diff === 0.5 ? (base % 2 === 0 ? base : base + 1) : Math.round(scaled)) / f;
		}
		case '$sum':
		case '$avg':
		case '$min':
		case '$max': {
			let values = list();
			if (values.length === 1 && Array.isArray(values[0])) values = values[0];
			if (op === '$sum') return numbers(values).reduce((a, b) => a + b, 0);
			if (op === '$avg') return numbers(values).length ? numbers(values).reduce((a, b) => a + b, 0) / numbers(values).length : null;
			const present = values.filter((v) => v !== null && v !== undefined).sort(compare);
			return present.length ? present[op === '$min' ? 0 : present.length - 1] : null;
		}
		case '$size': {
			const v = ev(Array.isArray(arg) ? arg[0] : arg);
			if (!Array.isArray(v)) throw new Error('$size membutuhkan array');
			return v.length;
		}
		case '$isArray':
			return Array.isArray(list()[0]);
		case '$in': {
			const [value, items] = list();
			return Array.isArray(items) && items.some((v) => isEqual(v, value));
		}
		case '$arrayElemAt': {
			const [items, index] = list();
			return Array.isArray(items) ? items[index < 0 ? items.length + index : index] : null;
		}
		case '$first':
		case '$last': {
			const items = ev(arg);
			return Array.isArray(items) ? items[op === '$first' ? 0 : items.length - 1] : items;
		}
		case '$slice': {
			const [items, a, b] = list();
			if (!Array.isArray(items)) return null;
			if (b !== undefined) {
				const start = a < 0 ? Math.max(0, items.length + a) : a;
				return items.slice(start, start + b);
			}
			return a < 0 ? items.slice(a) : items.slice(0, a);
		}
		case '$concatArrays': {
			const values = list();
			return values.some((v) => v === null || v === undefined) ? null : values.flat(1);
		}
		case '$setUnion': {
			const seen = new Map<string, any>();
			for (const v of list().flat(1)) seen.set(keyOf(v), v);
			return Array.from(seen.values());
		}
		case '$filter': {
			const items = ev(arg.input);
			if (!Array.isArray(items)) return null;
			return items.filter((item) => truthy(evaluate(arg.cond, doc, { ...vars, [arg.as || 'this']: item })));
		}
		case '$map': {
			const items = ev(arg.input);
			if (!Array.isArray(items)) return null;
			return items.map((item) => evaluate(arg.in, doc, { ...vars, [arg.as || 'this']: item }) ?? null);
		}
		case '$reduce': {
			const items = ev(arg.input);
			if (!Array.isArray(items)) return null;
			return items.reduce((value, item) => evaluate(arg.in, doc, { ...vars, value, this: item }), ev(arg.initialValue));
		}
		case '$objectToArray': {
			const v = ev(arg);
			return isPlainObject(v) ? Object.entries(v).map(([k, value]) => ({ k, v: value })) : null;
		}
		case '$arrayToObject': {
			const v = ev(arg);
			return Array.isArray(v) ? Object.fromEntries(v.map((x) => (Array.isArray(x) ? x : [x.k, x.v]))) : null;
		}
		case '$mergeObjects':
			return Object.assign({}, ...list().filter(isPlainObject));
		case '$concat': {
			const values = list();
			return values.some((v) => v === null || v === undefined) ? null : values.join('');
		}
		case '$toLower':
		case '$toUpper': {
			const v = String(list()[0] ?? '');
			return op === '$toLower' ? v.toLowerCase() : v.toUpperCase();
		}
		case '$toString': {
			const v = list()[0];
			return v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v);
		}
		case '$strLenCP':
			return Array.from(String(list()[0] ?? '')).length;
		case '$type': {
			const v = list()[0];
			if (v === undefined) return 'missing';
			if (v === null) return 'null';
			if (Array.isArray(v)) return 'array';
			if (v instanceof Date) return 'date';
			if (v instanceof ObjectId) return 'objectId';
			return typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? (Number.isInteger(v) ? 'int' : 'double') : typeof v;
		}
		case '$year':
			return datePart((d) => d.getUTCFullYear());
		case '$month':
			return datePart((d) => d.getUTCMonth() + 1);
		case '$dayOfMonth':
			return datePart((d) => d.getUTCDate());
		case '$dayOfWeek':
			return datePart((d) => d.getUTCDay() + 1);
		case '$hour':
			return datePart((d) => d.getUTCHours());
		case '$minute':
			return datePart((d) => d.getUTCMinutes());
		case '$dateToString': {
			const value = ev(arg.date);
			if (value === null || value === undefined) return arg.onNull !== undefined ? ev(arg.onNull) : null;
			return formatDate(value, ev(arg.format) || '%Y-%m-%dT%H:%M:%S.%LZ', ev(arg.timezone));
		}
		case '$dateTrunc': {
			const value = ev(arg.date);
			return value === null || value === undefined ? null : truncDate(value, ev(arg.unit), ev(arg.binSize) ?? 1, ev(arg.timezone));
		}
		case '$toLong':
		case '$toInt':
		case '$toDouble': {
			const v = list()[0];
			if (v === null || v === undefined) return null;
			const n = v instanceof Date ? v.getTime() : Number(v);
			if (Number.isNaN(n)) throw new Error(`${op}: nilai bukan angka`);
			return op === '$toDouble' ? n : Math.trunc(n);
		}
		case '$toDate': {
			const v = ev(arg);
			return v === null || v === undefined ? null : new Date(v);
		}
		default:
			throw new Error(`Operator agregasi tidak didukung: ${op}`);
	}
}

setExprEvaluator((expr, doc) => truthy(evaluate(expr, doc)));

// ── Urutan dan proyeksi ──

/** Kunci urut untuk array: nilai terkecil saat naik, terbesar saat turun. */
function sortKey(doc: any, parts: string[], direction: number): any {
	const v = fieldValue(doc, parts);
	if (!Array.isArray(v)) return v;
	if (v.length === 0) return undefined;
	return v.reduce((best, item) => (compare(item, best) * direction < 0 ? item : best));
}

export function sortDocs<T>(docs: T[], spec: Record<string, any>): T[] {
	const keys = Object.keys(spec).map((k) => ({ parts: splitPath(k), direction: spec[k] === -1 || spec[k] === 'desc' || spec[k] === 'descending' ? -1 : 1 }));
	return docs
		.map((doc) => ({ doc, keys: keys.map((k) => sortKey(doc, k.parts, k.direction)) }))
		.sort((a, b) => {
			for (let i = 0; i < keys.length; i++) {
				const c = compare(a.keys[i], b.keys[i]);
				if (c) return c * keys[i].direction;
			}
			return 0;
		})
		.map((x) => x.doc);
}

/** Salin hanya jalur yang diminta, menembus array dokumen. */
function pickPaths(value: any, tree: any): any {
	if (Array.isArray(value)) return value.filter((v) => typeof v === 'object' && v !== null).map((v) => pickPaths(v, tree));
	if (!isPlainObject(value)) return undefined;
	const out: any = {};
	for (const key of Object.keys(value)) {
		if (!(key in tree)) continue;
		if (tree[key] === true) out[key] = value[key];
		else {
			const v = pickPaths(value[key], tree[key]);
			if (v !== undefined) out[key] = v;
		}
	}
	return out;
}

function dropPaths(value: any, tree: any): any {
	if (Array.isArray(value)) return value.map((v) => dropPaths(v, tree));
	if (!isPlainObject(value)) return value;
	const out: any = {};
	for (const key of Object.keys(value)) {
		if (tree[key] === true) continue;
		out[key] = key in tree ? dropPaths(value[key], tree[key]) : value[key];
	}
	return out;
}

function pathTree(paths: string[]): any {
	const tree: any = {};
	for (const path of paths) {
		const parts = splitPath(path);
		let node = tree;
		for (let i = 0; i < parts.length; i++) {
			if (node[parts[i]] === true) break;
			if (i === parts.length - 1) node[parts[i]] = true;
			else node = node[parts[i]] ||= {};
		}
	}
	return tree;
}

const isFlag = (v: any) => typeof v === 'number' || typeof v === 'boolean';

export function projectDoc(doc: any, spec: Record<string, any>): any {
	const keys = Object.keys(spec);
	const others = keys.filter((k) => k !== '_id');
	const flags = others.filter((k) => isFlag(spec[k]));
	const onlySlices = others.length > 0 && others.every((k) => isFlag(spec[k]) || (isPlainObject(spec[k]) && '$slice' in spec[k] && !Array.isArray(spec[k].$slice)));
	const excluding = others.length ? onlySlices && flags.every((k) => !spec[k]) : isFlag(spec._id) && !spec._id;
	if (excluding) {
		const out = dropPaths(doc, pathTree(keys.filter((k) => isFlag(spec[k]) && !spec[k])));
		for (const key of others) {
			if (isFlag(spec[key])) continue;
			const parts = splitPath(key);
			const list = getPath(doc, parts);
			if (!Array.isArray(list)) continue;
			const copy = clone(getPath(out, parts.slice(0, -1)));
			if (parts.length > 1) setPath(out, parts.slice(0, -1), copy);
			setPath(out, parts, operator('$slice', [{ $literal: list }, spec[key].$slice], doc, {}));
		}
		return out;
	}
	const included = others.filter((k) => isFlag(spec[k]) && spec[k]);
	const withId = spec._id === undefined || (isFlag(spec._id) && spec._id);
	const out = pickPaths(doc, pathTree(withId ? ['_id', ...included] : included));
	for (const key of keys) {
		if (isFlag(spec[key])) continue;
		if (isPlainObject(spec[key]) && ('$slice' in spec[key] || '$elemMatch' in spec[key]) && Object.keys(spec[key]).length === 1 && !Array.isArray(spec[key].$slice)) {
			const list = getPath(doc, splitPath(key));
			if (!Array.isArray(list)) continue;
			if ('$slice' in spec[key]) setPath(out, splitPath(key), operator('$slice', [{ $literal: list }, spec[key].$slice], doc, {}));
			else setPath(out, splitPath(key), list.filter((item) => matches(item, spec[key].$elemMatch)).slice(0, 1));
			continue;
		}
		const v = evaluate(spec[key], doc);
		if (v !== undefined) setPath(out, splitPath(key), v);
	}
	return out;
}

// ── Tahapan ──

function group(docs: any[], spec: Record<string, any>): any[] {
	const { _id: idExpr, ...fields } = spec;
	const names = Object.keys(fields);
	const groups = new Map<string, { id: any; values: Record<string, any[]> }>();
	for (const doc of docs) {
		const id = evaluate(idExpr, doc) ?? null;
		const key = keyOf(id);
		let g = groups.get(key);
		if (!g) groups.set(key, (g = { id, values: Object.fromEntries(names.map((n) => [n, []])) }));
		for (const name of names) {
			const op = Object.keys(fields[name])[0];
			const v = op === '$count' ? 1 : evaluate(fields[name][op], doc);
			// Penjumlahan dan nilai awal/akhir tidak perlu menyimpan semua nilai.
			const list = g.values[name];
			if (op === '$sum' || op === '$count') list[0] = (list[0] || 0) + (typeof v === 'number' ? v : 0);
			else if (op === '$first') {
				if (list.length === 0) list.push(v);
			} else if (op === '$last') list[0] = v;
			else if (op === '$max' || op === '$min') {
				if (v !== undefined && v !== null && (list.length === 0 || compare(v, list[0]) * (op === '$max' ? 1 : -1) > 0)) list[0] = v;
			} else if (v !== undefined) list.push(v);
		}
	}
	return Array.from(groups.values(), (g) => {
		const out: any = { _id: g.id };
		for (const name of names) {
			const op = Object.keys(fields[name])[0];
			const list = g.values[name];
			if (op === '$sum' || op === '$count') out[name] = list[0] || 0;
			else if (op === '$first' || op === '$last' || op === '$max' || op === '$min') out[name] = list[0] ?? null;
			else if (op === '$push') out[name] = list;
			else if (op === '$avg') out[name] = numbers(list).length ? numbers(list).reduce((a, b) => a + b, 0) / numbers(list).length : null;
			else if (op === '$addToSet') out[name] = Array.from(new Map(list.map((v) => [keyOf(v), v])).values());
			else throw new Error(`Operator kelompok tidak didukung: ${op}`);
		}
		return out;
	});
}

function unwind(docs: any[], arg: any): any[] {
	const path = splitPath((typeof arg === 'string' ? arg : arg.path).slice(1));
	const keepEmpty = typeof arg === 'object' && arg.preserveNullAndEmptyArrays;
	const indexName = typeof arg === 'object' ? arg.includeArrayIndex : undefined;
	const out: any[] = [];
	for (const doc of docs) {
		const v = getPath(doc, path);
		if (!Array.isArray(v)) {
			if ((v !== undefined && v !== null) || keepEmpty) out.push(doc);
			continue;
		}
		if (v.length === 0 && keepEmpty) {
			const copy = clone(doc);
			unsetPath(copy, path);
			out.push(copy);
		}
		v.forEach((item, i) => {
			// Hanya induk jalur yang disalin; isi lain dibagi karena tidak diubah.
			const copy = { ...doc };
			let node: any = copy;
			for (const part of path.slice(0, -1)) node = node[part] = { ...node[part] };
			node[path[path.length - 1]] = item;
			if (indexName) copy[indexName] = i;
			out.push(copy);
		});
	}
	return out;
}

export type Lookup = (collection: string) => Promise<any[]>;

export async function runPipeline(input: any[], stages: any[], lookup: Lookup): Promise<any[]> {
	let docs = input;
	for (const stage of stages) {
		const op = Object.keys(stage)[0];
		const arg = stage[op];
		switch (op) {
			case '$match':
				docs = docs.filter((d) => matches(d, arg));
				break;
			case '$project':
				docs = docs.map((d) => projectDoc(d, arg));
				break;
			case '$addFields':
			case '$set':
				docs = docs.map((d) => {
					const copy = clone(d);
					for (const key of Object.keys(arg)) {
						const v = evaluate(arg[key], d);
						if (v !== undefined) setPath(copy, splitPath(key), v);
					}
					return copy;
				});
				break;
			case '$unset':
				docs = docs.map((d) => dropPaths(d, pathTree(Array.isArray(arg) ? arg : [arg])));
				break;
			case '$group':
				docs = group(docs, arg);
				break;
			case '$sort':
				docs = sortDocs(docs, arg);
				break;
			case '$limit':
				docs = docs.slice(0, arg);
				break;
			case '$skip':
				docs = docs.slice(arg);
				break;
			case '$unwind':
				docs = unwind(docs, arg);
				break;
			case '$count':
				docs = docs.length ? [{ [arg]: docs.length }] : [];
				break;
			case '$sortByCount':
				docs = sortDocs(group(docs, { _id: arg, count: { $sum: 1 } }), { count: -1 });
				break;
			case '$replaceRoot':
				docs = docs.map((d) => evaluate(arg.newRoot, d));
				break;
			case '$sample': {
				const pool = [...docs];
				docs = [];
				while (docs.length < arg.size && pool.length) docs.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
				break;
			}
			case '$facet': {
				const out: any = {};
				for (const name of Object.keys(arg)) out[name] = await runPipeline(docs, arg[name], lookup);
				docs = [out];
				break;
			}
			case '$lookup': {
				if (arg.pipeline) throw new Error('$lookup dengan pipeline tidak didukung');
				const others = await lookup(arg.from);
				docs = docs.map((d) => {
					const local = getPath(d, splitPath(arg.localField)) ?? null;
					const wanted = Array.isArray(local) ? local : [local];
					return { ...d, [arg.as]: others.filter((o) => matches(o, { [arg.foreignField]: { $in: wanted } })) };
				});
				break;
			}
			default:
				throw new Error(`Tahap agregasi tidak didukung: ${op}`);
		}
	}
	return docs;
}
