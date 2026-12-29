/** Skema dokumen: tipe, nilai bawaan, pemeriksaan, dan penyesuaian tipe untuk filter serta pembaruan. */
import type { IndexSpec } from './driver';
import { FieldKinds, type FieldKind } from './fields';
import type { Filter } from './match';
import { isOperatorUpdate } from './update';
import { ObjectId, clone, compare, getPath, isPlainObject, keyOf, setPath, splitPath } from './values';

export class Mixed {}

export interface Node {
	kind: FieldKind | 'mixed' | 'buffer' | 'object' | 'array';
	opts: Record<string, any>;
	fields?: Map<string, Node>;
	of?: Node;
	/** Objek bersarang biasa: selalu ada beserta nilai bawaannya */
	nested?: boolean;
	/** Subdokumen yang mendapat `_id` sendiri */
	ownId?: boolean;
}

export interface SchemaOptions {
	timestamps?: boolean;
	collection?: string;
	_id?: boolean;
	minimize?: boolean;
	/** Kolom bernilai tunggal yang disimpan terpisah; hanya untuk koleksi besar yang sering dihitung */
	columns?: string[];
	[key: string]: any;
}

export class CastError extends Error {
	kind: string;
	value: unknown;
	path: string;
	constructor(kind: string, value: unknown, path: string) {
		let shown: string;
		try {
			shown = typeof value === 'string' ? `"${value.slice(0, 80)}"` : String(JSON.stringify(value)).slice(0, 80);
		} catch {
			shown = typeof value;
		}
		super(`Cast to ${kind} failed for value ${shown} at path "${path}"`);
		this.name = 'CastError';
		this.kind = kind;
		this.value = value;
		this.path = path;
	}
}

export class FieldError extends Error {
	constructor(readonly path: string, readonly kind: string, message: string, readonly value?: unknown) {
		super(message);
		this.name = 'ValidatorError';
	}
	get properties() {
		return { path: this.path, type: this.kind, message: this.message, value: this.value };
	}
}

export class ValidationError extends Error {
	errors: Record<string, FieldError | CastError>;
	constructor(model: string, errors: Record<string, FieldError | CastError>) {
		super(`${model} validation failed: ${Object.values(errors).map((e) => `${e.path}: ${e.message}`).join(', ')}`);
		this.name = 'ValidationError';
		this.errors = errors;
	}
}

// ── Membaca definisi ──

const PRIMITIVES = new Map<any, Node['kind']>([
	[String, 'string'],
	[Number, 'number'],
	[Boolean, 'boolean'],
	[Date, 'date'],
	[ObjectId, 'id'],
	[Mixed, 'mixed'],
	[Object, 'mixed'],
	[Buffer, 'buffer'],
]);

function parseType(type: any, opts: Record<string, any>): Node {
	if (type instanceof Schema) return { kind: 'object', opts, fields: type.fields, ownId: type.options._id !== false };
	if (Array.isArray(type)) {
		if (type.length === 0) return { kind: 'array', opts, of: { kind: 'mixed', opts: {} } };
		const of = parseField(type[0], true);
		// `{ type: [String], enum: [...] }` berlaku untuk tiap isinya
		if (opts.enum && of.kind === 'string') of.opts = { ...of.opts, enum: opts.enum };
		return { kind: 'array', opts, of };
	}
	if (type === Array) return { kind: 'array', opts, of: { kind: 'mixed', opts: {} } };
	const kind = PRIMITIVES.get(type);
	if (kind) return { kind, opts };
	if (isPlainObject(type)) {
		if (Object.keys(type).length === 0) return { kind: 'mixed', opts };
		const { _id, ...fields } = type;
		return { kind: 'object', opts, fields: parseFields(fields), ownId: _id !== false };
	}
	throw new Error(`Tipe skema tidak dikenal: ${String(type)}`);
}

function parseField(def: any, inArray = false): Node {
	if (def instanceof Schema || Array.isArray(def) || PRIMITIVES.has(def) || def === Array) return parseType(def, {});
	if (!isPlainObject(def)) throw new Error('Definisi kolom tidak dikenal');
	// `{ type: { type: String } }` adalah objek yang punya kolom bernama "type"
	const isTyped = def.type !== undefined && !(isPlainObject(def.type) && def.type.type !== undefined);
	if (isTyped) return parseType(def.type, def);
	if (Object.keys(def).length === 0) return { kind: 'mixed', opts: {} };
	if (inArray) return parseType(def, {});
	return { kind: 'object', opts: {}, fields: parseFields(def), nested: true };
}

function parseFields(definition: Record<string, any>): Map<string, Node> {
	return new Map(Object.keys(definition).map((key) => [key, parseField(definition[key])]));
}

export class Schema<_T = any> {
	static Types = { ObjectId, Mixed, String, Number, Boolean, Date, Buffer };
	readonly fields: Map<string, Node>;
	readonly options: SchemaOptions;
	readonly indexSpecs: IndexSpec[] = [];
	readonly beforeSave: ((this: any) => unknown)[] = [];

	constructor(definition: Record<string, any> = {}, options: SchemaOptions = {}) {
		const { _id, ...fields } = definition;
		this.fields = parseFields(fields);
		this.options = { ...options, ...(_id === false ? { _id: false } : {}) };
		if (options.timestamps) {
			for (const name of ['createdAt', 'updatedAt']) if (!this.fields.has(name)) this.fields.set(name, { kind: 'date', opts: {} });
		}
	}

	index(key: Record<string, any>, options: Omit<IndexSpec, 'key'> = {}): this {
		this.indexSpecs.push({ ...options, key });
		return this;
	}

	pre(event: 'save', work: (this: any) => unknown): this {
		if (event !== 'save') throw new Error(`Kait ${event} tidak didukung`);
		this.beforeSave.push(work);
		return this;
	}

	get root(): Node {
		return { kind: 'object', opts: {}, fields: this.fields, nested: true };
	}

	/** Jalur bernilai tunggal, jalur array, dan semua indeks. */
	describe(): { kinds: FieldKinds; arrays: Set<string>; indexes: IndexSpec[] } {
		const kinds = new FieldKinds();
		const arrays = new Set<string>();
		const indexes: IndexSpec[] = [];
		const walk = (fields: Map<string, Node>, prefix: string, inArray: boolean) => {
			for (const [name, node] of Array.from(fields)) {
				const path = prefix + name;
				const { opts } = node;
				if (opts.unique || opts.index || opts.sparse || opts.expires !== undefined) {
					const extra = typeof opts.index === 'object' ? opts.index : {};
					indexes.push({ key: { [path]: 1 }, ...extra, ...(opts.unique ? { unique: true } : {}), ...(opts.sparse ? { sparse: true } : {}), ...(opts.expires !== undefined ? { expireAfterSeconds: Number(opts.expires) } : {}) });
				}
				if (node.kind === 'array') {
					arrays.add(path);
					if (node.of?.fields) walk(node.of.fields, `${path}.`, true);
				} else if (node.kind === 'object') walk(node.fields!, `${path}.`, inArray);
				else if (inArray) arrays.add(path);
				else if (node.kind !== 'mixed' && node.kind !== 'buffer') kinds.set(path, node.kind);
			}
		};
		walk(this.fields, '', false);
		for (const path of this.options.columns || []) if (kinds.has(path)) kinds.stored.add(path);
		return { kinds, arrays, indexes: [...indexes, ...this.indexSpecs] };
	}
}

/** Cari node untuk jalur; indeks angka dan penanda posisi dilewati. `within` = di bawah kolom bebas. */
export function nodeAt(root: Node, path: string): { node: Node; within: boolean } | null {
	let node: Node = root;
	for (const part of splitPath(path)) {
		if (node.kind === 'mixed') return { node, within: true };
		if (node.kind === 'array') {
			if (/^(\d+|\$|\$\[.*\])$/.test(part)) {
				node = node.of!;
				continue;
			}
			node = node.of!;
			if (node.kind === 'mixed') return { node, within: true };
		}
		if (node.kind !== 'object') return null;
		if (part === '_id' && (node.ownId || node === root)) return { node: { kind: 'id', opts: {} }, within: false };
		const next = node.fields!.get(part);
		if (!next) return null;
		node = next;
	}
	return { node, within: false };
}

// ── Penyesuaian tipe ──

const TRUE = new Set<any>([true, 'true', 1, '1', 'yes']);
const FALSE = new Set<any>([false, 'false', 0, '0', 'no']);

export function castScalar(node: Node, value: any, path: string): any {
	if (value === undefined || value === null) return value;
	switch (node.kind) {
		case 'string': {
			let text: string;
			if (typeof value === 'string') text = value;
			else if (value?._id && !(value instanceof ObjectId) && typeof value._id !== 'object') text = String(value._id);
			else if (typeof value === 'object' && (Array.isArray(value) || isPlainObject(value) || value.toString === Object.prototype.toString)) throw new CastError('string', value, path);
			else text = String(value);
			if (node.opts.trim) text = text.trim();
			if (node.opts.lowercase) text = text.toLowerCase();
			if (node.opts.uppercase) text = text.toUpperCase();
			return text;
		}
		case 'number': {
			if (value === '') return null;
			if (typeof value === 'string' || typeof value === 'boolean') value = Number(value);
			else if (value instanceof Date) value = value.getTime();
			if (typeof value !== 'number' || Number.isNaN(value)) throw new CastError('Number', value, path);
			return value;
		}
		case 'boolean':
			if (TRUE.has(value)) return true;
			if (FALSE.has(value)) return false;
			throw new CastError('Boolean', value, path);
		case 'date': {
			if (value === '') return null;
			if (typeof value === 'boolean') throw new CastError('date', value, path);
			const date = value instanceof Date ? value : typeof value === 'number' || (typeof value === 'string' && /^-?\d{5,}$/.test(value)) ? new Date(Number(value)) : new Date(value);
			if (Number.isNaN(date.getTime())) throw new CastError('date', value, path);
			return date;
		}
		case 'id': {
			const id = value instanceof ObjectId ? value : typeof value === 'object' && value._id ? value._id : value;
			if (!ObjectId.isValid(id)) throw new CastError('ObjectId', value, path);
			return id instanceof ObjectId ? id : new ObjectId(id);
		}
		default:
			return value;
	}
}

interface CastOptions {
	/** Isi nilai bawaan pada subdokumen */
	defaults: boolean;
	/** Dokumen lama: kolom yang sengaja dikosongkan tidak diisi bawaan lagi, hanya subdokumen baru */
	existing?: boolean;
	/** Isi lama dari database: kolom di luar skema yang memang sudah ada dibiarkan */
	original?: any;
	/** Kumpulkan galat per kolom, bukan langsung gagal */
	errors?: Record<string, FieldError | CastError>;
}

export function castValue(node: Node, value: any, path: string, options: CastOptions): any {
	if (value === undefined) return undefined;
	try {
		if (node.kind === 'mixed' || node.kind === 'buffer') return clone(value);
		if (node.kind === 'array') {
			if (value === null) return null;
			const list = Array.isArray(value) ? value : [value];
			const { original } = options;
			return list.map((item, i) => {
				const old = Array.isArray(original) ? original[i] : undefined;
				return castValue(node.of!, item, `${path}.${i}`, { ...options, original: old }) ?? null;
			});
		}
		if (node.kind === 'object') {
			if (value === null) return node.nested ? undefined : null;
			if (typeof value !== 'object' || Array.isArray(value) || value instanceof Date || value instanceof ObjectId) throw new CastError('Object', value, path);
			return castObject(node, value, path ? `${path}.` : '', options);
		}
		return castScalar(node, value, path);
	} catch (e) {
		if (options.errors && e instanceof CastError) {
			options.errors[path] = e;
			return undefined;
		}
		throw e;
	}
}

function castObject(node: Node, value: any, prefix: string, options: CastOptions): any {
	const source = typeof value.toObject === 'function' ? value.toObject() : value;
	const out: any = {};
	const { original } = options;
	if (node.ownId) out._id = source._id !== undefined ? castScalar({ kind: 'id', opts: {} }, source._id, `${prefix}_id`) : options.defaults ? new ObjectId() : undefined;
	if (out._id === undefined) delete out._id;
	for (const key of Object.keys(source)) {
		const field = node.fields!.get(key);
		if (!field) {
			if (key !== '_id' && original && typeof original === 'object' && key in original) out[key] = clone(source[key]);
			continue;
		}
		const v = castValue(field, source[key], prefix + key, { ...options, original: original?.[key] });
		if (v !== undefined) out[key] = v;
	}
	const emptiedOnPurpose = options.existing && (node.nested || prefix === '');
	if (options.defaults && !emptiedOnPurpose) fillDefaults(node, out);
	return out;
}

const defaultOf = (node: Node): any => {
	const d = node.opts.default;
	return typeof d === 'function' ? d() : clone(d);
};

/** Isi kolom yang belum ada dengan nilai bawaannya. */
export function fillDefaults(node: Node, target: any, wanted?: (path: string) => boolean, prefix = ''): void {
	for (const [key, field] of Array.from(node.fields!)) {
		const path = prefix + key;
		if (wanted && !wanted(path)) continue;
		if (field.kind === 'object' && field.nested) {
			if (target[key] === undefined) {
				const child = {};
				fillDefaults(field, child, wanted, `${path}.`);
				if (Object.keys(child).length) target[key] = child;
			} else if (isPlainObject(target[key])) fillDefaults(field, target[key], wanted, `${path}.`);
			continue;
		}
		if (target[key] === undefined) {
			const hasDefault = 'default' in field.opts;
			if (field.kind === 'array' && !hasDefault) target[key] = [];
			else if (hasDefault) {
				const v = defaultOf(field);
				if (v !== undefined) target[key] = castValue(field, v, path, { defaults: true });
			}
		} else if (field.kind === 'object' && isPlainObject(target[key])) fillDefaults(field, target[key], wanted, `${path}.`);
		else if (field.kind === 'array' && field.of?.kind === 'object' && Array.isArray(target[key])) {
			for (const item of target[key]) if (isPlainObject(item)) fillDefaults(field.of, item, wanted, `${path}.`);
		}
	}
}

// ── Pemeriksaan ──

const optionValue = (v: any) => (Array.isArray(v) ? { value: v[0], message: v[1] } : isPlainObject(v) && 'value' in v ? v : { value: v, message: undefined });

export function validateValue(node: Node, value: any, path: string, owner: any, errors: Record<string, FieldError | CastError>): void {
	if (errors[path]) return;
	const fail = (kind: string, message: string) => {
		errors[path] ||= new FieldError(path, kind, message, value);
	};
	const { opts } = node;
	const empty = value === undefined || value === null;
	if (opts.required !== undefined) {
		const [rule, message] = Array.isArray(opts.required) ? opts.required : [opts.required, undefined];
		const required = typeof rule === 'function' ? rule.call(owner) : rule;
		if (required && (empty || (node.kind === 'string' && value === ''))) return fail('required', message || `Path \`${path}\` is required.`);
	}
	if (node.kind === 'object') {
		if (empty && !node.nested) return;
		const source = value || {};
		for (const [key, field] of Array.from(node.fields!)) validateValue(field, source[key], path ? `${path}.${key}` : key, source, errors);
		return;
	}
	if (empty) return;
	if (node.kind === 'array') {
		if (Array.isArray(value)) value.forEach((item, i) => validateValue(node.of!, item, `${path}.${i}`, owner, errors));
	}
	if (node.kind === 'string') {
		if (opts.enum) {
			const allowed: any[] = Array.isArray(opts.enum) ? opts.enum : opts.enum.values || Object.values(opts.enum);
			if (!allowed.includes(value)) return fail('enum', opts.enum.message || `\`${value}\` is not a valid enum value for path \`${path}\`.`);
		}
		if (opts.maxlength !== undefined) {
			const { value: max, message } = optionValue(opts.maxlength);
			if (value.length > max) return fail('maxlength', message || `Path \`${path}\` (length ${value.length}) is longer than the maximum allowed length (${max}).`);
		}
		if (opts.minlength !== undefined) {
			const { value: min, message } = optionValue(opts.minlength);
			if (value.length < min) return fail('minlength', message || `Path \`${path}\` (length ${value.length}) is shorter than the minimum allowed length (${min}).`);
		}
		if (opts.match !== undefined) {
			const { value: re, message } = optionValue(opts.match);
			if (value !== '' && !new RegExp(re.source, re.flags.replace('g', '')).test(value)) return fail('regexp', message || `Path \`${path}\` is invalid (${value}).`);
		}
	}
	if (node.kind === 'number' && Array.isArray(opts.enum) && !opts.enum.includes(value)) return fail('enum', `\`${value}\` is not a valid enum value for path \`${path}\`.`);
	if (node.kind === 'number' || node.kind === 'date') {
		if (opts.min !== undefined) {
			const { value: min, message } = optionValue(opts.min);
			if (compare(value, node.kind === 'date' ? new Date(min) : min) < 0) return fail('min', message || `Path \`${path}\` (${value}) is less than minimum allowed value (${min}).`);
		}
		if (opts.max !== undefined) {
			const { value: max, message } = optionValue(opts.max);
			if (compare(value, node.kind === 'date' ? new Date(max) : max) > 0) return fail('max', message || `Path \`${path}\` (${value}) is more than maximum allowed value (${max}).`);
		}
	}
	for (const rule of ([] as any[]).concat(opts.validate || [])) {
		const check = typeof rule === 'function' ? rule : rule.validator;
		if (!check.call(owner, value)) return fail('user defined', (typeof rule.message === 'function' ? rule.message({ path, value }) : rule.message) || `Validator failed for path \`${path}\` with value \`${value}\``);
	}
}

// ── Filter dan pembaruan ──

const LIST_OPS = new Set(['$in', '$nin', '$all']);
const RAW_OPS = new Set(['$exists', '$size', '$type', '$mod', '$options', '$regex', '$expr']);

function castCondition(node: Node, value: any, path: string): any {
	const item = node.kind === 'array' ? node.of! : node;
	const one = (v: any): any => {
		if (v === null || v === undefined || v instanceof RegExp) return v;
		if (node.kind === 'array' && Array.isArray(v)) return v.map((x) => (item.kind === 'object' ? x : castScalar(item, x, path)));
		if (item.kind === 'object' || item.kind === 'mixed' || item.kind === 'array') return v;
		return castScalar(item, v, path);
	};
	if (!isPlainObject(value) || !Object.keys(value).some((k) => k.startsWith('$'))) return one(value);
	const out: any = {};
	for (const op of Object.keys(value)) {
		const arg = value[op];
		if (LIST_OPS.has(op)) out[op] = (Array.isArray(arg) ? arg : [arg]).map((v) => (isPlainObject(v) && v.$elemMatch ? castCondition(node, v, path) : one(v)));
		else if (op === '$elemMatch') out[op] = item.kind === 'object' ? castFilter(item, arg) : castCondition(item, arg, path);
		else if (op === '$not') out[op] = arg instanceof RegExp ? arg : castCondition(node, arg, path);
		else out[op] = RAW_OPS.has(op) ? arg : one(arg);
	}
	return out;
}

export function castFilter(root: Node, filter: Filter | null | undefined): Filter {
	const out: Filter = {};
	for (const key of Object.keys(filter || {})) {
		const value = filter![key];
		if (key === '$and' || key === '$or' || key === '$nor') {
			if (!Array.isArray(value) || value.length === 0) throw new Error(`${key} membutuhkan array yang tidak kosong`);
			out[key] = value.map((f: Filter) => castFilter(root, f));
		}
		else if (key.startsWith('$')) out[key] = value;
		else {
			const found = nodeAt(root, key);
			out[key] = found && !found.within ? castCondition(found.node, value, key) : value;
		}
	}
	return out;
}

const PUSH_MODIFIERS = new Set(['$each', '$slice', '$position', '$sort']);

/** Sesuaikan tipe pembaruan dengan skema. Kolom di luar skema dibuang, kecuali di dalam kolom bebas. */
export function castUpdate(schema: Schema, input: any, options: { timestamps?: boolean; runValidators?: boolean; model?: string } = {}): any {
	if (Array.isArray(input)) {
		const stamped = schema.options.timestamps && options.timestamps !== false;
		return stamped ? [...input, { $set: { updatedAt: new Date() } }] : input;
	}
	const { root } = schema;
	const update: any = {};
	if (isOperatorUpdate(input)) {
		for (const op of Object.keys(input)) {
			if (op.startsWith('$')) update[op] = { ...(update[op] || {}), ...input[op] };
			else update.$set = { ...(update.$set || {}), [op]: input[op] };
		}
	} else update.$set = { ...(typeof input?.toObject === 'function' ? input.toObject() : input) };

	const errors: Record<string, FieldError | CastError> = {};
	const out: any = {};
	for (const op of Object.keys(update)) {
		const fields: any = {};
		for (const path of Object.keys(update[op] || {})) {
			const value = update[op][path];
			if (value === undefined && op !== '$unset') continue;
			if (path === '_id') {
				if (op === '$setOnInsert' || op === '$set') fields[path] = castScalar({ kind: 'id', opts: {} }, value, path);
				continue;
			}
			if (path === '__v') {
				fields[path] = value;
				continue;
			}
			const found = nodeAt(root, path);
			if (!found) continue;
			const { node, within } = found;
			if (within) {
				fields[path] = clone(value);
				continue;
			}
			const item = node.kind === 'array' ? node.of! : node;
			switch (op) {
				case '$set':
				case '$setOnInsert':
				case '$min':
				case '$max':
					// Objek bersarang ditulis apa adanya; hanya subdokumen di dalamnya yang mendapat nilai bawaan
					fields[path] = value === null ? null : castValue(node, value, path, { defaults: true, existing: true });
					if (options.runValidators) validateValue(node, fields[path], path, null, errors);
					break;
				case '$inc':
				case '$mul':
					fields[path] = castScalar({ kind: 'number', opts: {} }, value, path);
					break;
				case '$push':
				case '$addToSet':
					if (isPlainObject(value) && '$each' in value) {
						fields[path] = { $each: value.$each.map((v: any, i: number) => castValue(item, v, `${path}.${i}`, { defaults: true })) };
						for (const k of Object.keys(value)) if (k !== '$each' && PUSH_MODIFIERS.has(k)) fields[path][k] = value[k];
					} else fields[path] = castValue(item, value, path, { defaults: true });
					break;
				case '$pull':
					fields[path] = item.kind === 'object' && isPlainObject(value) ? castFilter(item, value) : castCondition(item, value, path);
					break;
				case '$pullAll':
					fields[path] = value.map((v: any) => castScalar(item, v, path));
					break;
				default:
					fields[path] = value;
			}
		}
		if (Object.keys(fields).length) out[op] = fields;
	}
	if (Object.keys(errors).length) throw new ValidationError(options.model || 'Data', errors);

	if (schema.options.timestamps && options.timestamps !== false) {
		const now = new Date();
		for (const op of ['$set', '$unset']) if (out[op]) delete out[op].createdAt;
		out.$set = { ...(out.$set || {}), updatedAt: now };
		if (out.$setOnInsert) delete out.$setOnInsert.updatedAt;
		out.$setOnInsert = { createdAt: now, ...(out.$setOnInsert || {}) };
	}
	return out;
}

/** Buang objek kosong; dipakai saat menyimpan dokumen. */
export function minimize(value: any, isRoot = true): any {
	if (Array.isArray(value)) return value.map((v) => (isPlainObject(v) ? minimize(v) : v));
	if (!isPlainObject(value)) return value;
	const out: any = {};
	for (const key of Object.keys(value)) {
		const v = minimize(value[key], false);
		if (v !== undefined) out[key] = v;
	}
	return !isRoot && Object.keys(out).length === 0 ? undefined : out;
}

/** Selisih dua dokumen sebagai `$set`/`$unset` per kolom, supaya suntingan orang lain pada kolom lain tidak tertimpa. */
export function difference(before: any, after: any, prefix = '', out: { $set: any; $unset: any } = { $set: {}, $unset: {} }) {
	for (const key of Object.keys(after)) {
		const [a, b] = [before[key], after[key]];
		if (b === undefined) continue;
		if (isPlainObject(a) && isPlainObject(b) && Object.keys(b).length && /^[^.$]+$/.test(key) && Object.keys({ ...a, ...b }).every((k) => /^[^.$]+$/.test(k))) difference(a, b, `${prefix}${key}.`, out);
		else if (keyOf(a) !== keyOf(b) || (a === undefined && b === null)) out.$set[prefix + key] = b;
	}
	for (const key of Object.keys(before)) if (after[key] === undefined && before[key] !== undefined) out.$unset[prefix + key] = 1;
	return out;
}

export { getPath, setPath };
