/** Model, dokumen, dan kueri berantai di atas penyimpanan PostgreSQL. */
import { projectDoc } from './aggregate';
import { Client, type Collection, type Db, type FindOptions } from './driver';
import type { Filter } from './match';
import { CastError, FieldError, Schema, ValidationError, castFilter, castUpdate, castValue, difference, fillDefaults, minimize, nodeAt, validateValue } from './schema';
import { ObjectId, clone, getPath, isPlainObject, setPath, splitPath } from './values';

type PopulateOption = string | { path: string; select?: any; model?: any; match?: Filter; populate?: any };

const STATE = Symbol('keadaan');
interface DocState {
	/** Isi terakhir yang diketahui ada di database; kosong untuk dokumen baru */
	saved: any | null;
	/** Kolom yang tidak ikut dibaca (`select`), jadi tidak boleh dianggap terhapus */
	partial: boolean;
}

// ── Dokumen ──

export class Document {
	[key: string]: any;

	constructor(data: any = {}, state?: DocState) {
		Object.defineProperty(this, STATE, { value: state || { saved: null, partial: false }, enumerable: false, writable: true });
		if (state) {
			Object.assign(this, data);
			return;
		}
		const model = this.constructor as unknown as ModelStatic;
		const errors: Record<string, FieldError | CastError> = {};
		const { _id, ...rest } = typeof data?.toObject === 'function' ? data.toObject() : data || {};
		this._id = _id === undefined || _id === null ? new ObjectId() : castValue({ kind: 'id', opts: {} }, _id, '_id', { defaults: true });
		const cast = castValue(model.schema.root, rest, '', { defaults: true, errors });
		Object.assign(this, cast);
		// Nilai yang salah tipe dilaporkan saat disimpan, bersama galat lainnya
		for (const path of Object.keys(errors)) setPath(this, splitPath(path), getPath(rest, splitPath(path)));
	}

	get id(): string {
		return String(this._id);
	}

	set id(_value: string) {
		// Dibaca saja
	}

	get isNew(): boolean {
		return (this as any)[STATE].saved === null;
	}

	toObject(_options?: any): any {
		const out: any = {};
		const { schema } = this.constructor as unknown as ModelStatic;
		const { saved } = (this as any)[STATE] as DocState;
		for (const key of Object.keys(this)) {
			const v = (this as any)[key];
			// Tempelan di luar skema tidak ikut, kecuali memang sudah tersimpan begitu
			const known = key === '_id' || key === '__v' || schema.fields.has(key) || !!(saved && key in saved);
			if (known && v !== undefined && typeof v !== 'function') out[key] = clone(v);
		}
		return minimize(out);
	}

	toJSON(): any {
		return this.toObject();
	}

	get(path: string): any {
		return getPath(this, splitPath(path));
	}

	set(path: string | Record<string, any>, value?: any): this {
		if (typeof path === 'string') setPath(this, splitPath(path), value);
		else for (const key of Object.keys(path)) this.set(key, path[key]);
		return this;
	}

	/** Perubahan selalu ditemukan dengan membandingkan isi, jadi tidak perlu ditandai. */
	markModified(_path?: string): void {}

	isModified(path?: string): boolean {
		const { saved } = (this as any)[STATE] as DocState;
		if (!saved) return true;
		const { $set, $unset } = difference(saved, this.toObject());
		const changed = [...Object.keys($set), ...Object.keys($unset)];
		return path ? changed.some((p) => p === path || p.startsWith(`${path}.`) || path.startsWith(`${p}.`)) : changed.length > 0;
	}

	/** Sesuaikan tipe dan periksa; hasilnya isi yang siap disimpan. */
	private checked(): any {
		const model = this.constructor as unknown as ModelStatic;
		const { saved, partial } = (this as any)[STATE] as DocState;
		const errors: Record<string, FieldError | CastError> = {};
		const { _id, __v, ...rest } = this.toObject();
		const cast = castValue(model.schema.root, rest, '', { defaults: !partial, existing: saved !== null, original: saved || undefined, errors });
		if (partial) {
			for (const [name, node] of Array.from(model.schema.fields)) if (cast[name] !== undefined) validateValue(node, cast[name], name, cast, errors);
		} else validateValue(model.schema.root, cast, '', cast, errors);
		if (Object.keys(errors).length) throw new ValidationError(model.modelName, errors);
		return { _id, ...cast, ...(__v === undefined ? {} : { __v }) };
	}

	async validate(): Promise<void> {
		this.checked();
	}

	async save(options: { timestamps?: boolean; validateBeforeSave?: boolean } = {}): Promise<this> {
		const model = this.constructor as unknown as ModelStatic;
		const state = (this as any)[STATE] as DocState;
		for (const work of model.schema.beforeSave) await work.call(this);
		const stamps = model.schema.options.timestamps && options.timestamps !== false;
		const now = new Date();
		const coll = await model.ready();
		if (!state.saved) {
			if (stamps) {
				this.createdAt ??= now;
				this.updatedAt ??= now;
			}
			this.__v ??= 0;
			const doc = this.checked();
			const stored = minimize(doc);
			await coll.insertOne(stored);
			this.absorb(doc);
			state.saved = clone(stored);
			return this;
		}
		const doc = this.checked();
		const { $set, $unset } = difference(state.saved, minimize(doc));
		if (Object.keys($set).length || Object.keys($unset).length) {
			if (stamps && !('updatedAt' in $set)) {
				$set.updatedAt = now;
				doc.updatedAt = now;
			}
			const update: any = {};
			if (Object.keys($set).length) update.$set = $set;
			if (Object.keys($unset).length) update.$unset = $unset;
			const r = await coll.updateOne({ _id: this._id }, update);
			if (!r.matchedCount) {
				const e: any = new Error(`No document found for query "{ _id: ${this._id} }" on model "${model.modelName}"`);
				e.name = 'DocumentNotFoundError';
				throw e;
			}
		}
		this.absorb(doc);
		state.saved = clone(minimize(doc));
		return this;
	}

	/** Pasang hasil penyesuaian tipe; rujukan yang sudah diisi `populate` dibiarkan. */
	private absorb(doc: any): void {
		const model = this.constructor as unknown as ModelStatic;
		for (const key of Object.keys(doc)) {
			const current = (this as any)[key];
			const isFilled = current instanceof Document || (Array.isArray(current) && current.some((v) => v instanceof Document));
			if (!isFilled) (this as any)[key] = doc[key];
		}
		for (const key of Object.keys(this)) if (!(key in doc) && model.schema.fields.has(key)) delete (this as any)[key];
	}

	async deleteOne(): Promise<this> {
		const coll = await (this.constructor as unknown as ModelStatic).ready();
		await coll.deleteOne({ _id: this._id });
		return this;
	}

	async populate(path: PopulateOption | PopulateOption[], select?: any): Promise<this> {
		await populateDocs(this.constructor as unknown as ModelStatic, [this], toPopulateList(path, select), false);
		return this;
	}
}

// ── Isi rujukan ──

function toPopulateList(path: PopulateOption | PopulateOption[], select?: any): Exclude<PopulateOption, string>[] {
	const list = Array.isArray(path) ? path : [path];
	return list.flatMap((p) => (typeof p === 'string' ? p.split(/\s+/).filter(Boolean).map((x) => ({ path: x, select })) : [p]));
}

function visitRefs(target: any, parts: string[], visit: (holder: any, key: string) => void): void {
	if (target === null || target === undefined) return;
	if (Array.isArray(target)) return target.forEach((t) => visitRefs(t, parts, visit));
	if (typeof target !== 'object') return;
	if (parts.length === 1) return visit(target, parts[0]);
	visitRefs(target[parts[0]], parts.slice(1), visit);
}

async function populateDocs(model: ModelStatic, docs: any[], list: Exclude<PopulateOption, string>[], lean: boolean): Promise<void> {
	for (const option of list) {
		const found = nodeAt(model.schema.root, option.path);
		const node = found?.node.kind === 'array' ? found.node.of! : found?.node;
		const refName = option.model || node?.opts.ref || (found?.node.opts.ref as string);
		if (!refName) continue;
		const other: ModelStatic = typeof refName === 'string' ? model.db.model(refName) : refName;
		const parts = splitPath(option.path);
		const ids = new Map<string, any>();
		const idOf = (v: any) => (v instanceof ObjectId ? v : v?._id ?? v);
		for (const doc of docs) {
			visitRefs(doc, parts, (holder, key) => {
				for (const v of Array.isArray(holder[key]) ? holder[key] : [holder[key]]) {
					const id = idOf(v);
					if (id !== null && id !== undefined && ObjectId.isValid(id)) ids.set(String(id), new ObjectId(id));
				}
			});
		}
		let query = other.find({ ...(option.match || {}), _id: { $in: Array.from(ids.values()) } });
		const selected = toProjection(option.select);
		// `_id` tetap dibaca untuk mencocokkan, lalu dibuang bila memang tidak diminta
		const hideId = selected?._id === 0;
		if (selected) query = query.select(hideId ? Object.fromEntries(Object.entries(selected).filter(([k]) => k !== '_id')) : selected);
		if (option.populate) query = query.populate(option.populate);
		const rows: any[] = ids.size ? await (lean ? query.lean() : query) : [];
		const byId = new Map(rows.map((r) => [String(r._id), r]));
		if (hideId) for (const r of rows) delete r._id;
		for (const doc of docs) {
			visitRefs(doc, parts, (holder, key) => {
				const v = holder[key];
				if (Array.isArray(v)) holder[key] = v.map((x) => byId.get(String(idOf(x)))).filter((x) => x !== undefined);
				else if (v !== null && v !== undefined) holder[key] = byId.get(String(idOf(v))) ?? null;
			});
		}
	}
}

// ── Kueri ──

function toProjection(select: any): Record<string, any> | null {
	if (!select) return null;
	if (Array.isArray(select)) return toProjection(select.join(' '));
	if (typeof select === 'object') return Object.keys(select).length ? { ...select } : null;
	const out: Record<string, any> = {};
	for (const word of String(select).split(/\s+/).filter(Boolean)) {
		if (word.startsWith('-')) out[word.slice(1)] = 0;
		else out[word.replace(/^\+/, '')] = 1;
	}
	return Object.keys(out).length ? out : null;
}

function toSort(sort: any): Record<string, any> | null {
	if (!sort) return null;
	if (typeof sort === 'string') return Object.fromEntries(sort.split(/\s+/).filter(Boolean).map((w) => (w.startsWith('-') ? [w.slice(1), -1] : [w, 1])));
	if (Array.isArray(sort)) return Object.fromEntries(sort);
	const down = new Set<any>([-1, '-1', 'desc', 'descending']);
	return Object.fromEntries(Object.entries(sort).map(([k, v]) => [k, down.has(v) ? -1 : 1]));
}

type Operation = (q: Query<any>, coll: Collection) => Promise<any>;

export class Query<T> implements Promise<T> {
	readonly [Symbol.toStringTag] = 'Query';
	filter: Filter;
	projection: Record<string, any> | null = null;
	sorting: Record<string, any> | null = null;
	limitTo = 0;
	skipTo = 0;
	isLean = false;
	private populates: Exclude<PopulateOption, string>[] = [];
	private failure: Error | null = null;

	constructor(readonly model: ModelStatic, filter: Filter | null | undefined, private run: Operation, options: any = {}) {
		this.filter = filter || {};
		if (options) {
			if (options.projection || options.fields) this.projection = toProjection(options.projection || options.fields);
			if (options.sort) this.sorting = toSort(options.sort);
			if (options.limit) this.limitTo = Number(options.limit) || 0;
			if (options.skip) this.skipTo = Number(options.skip) || 0;
			if (options.lean) this.isLean = true;
			if (options.populate) this.populate(options.populate);
		}
	}

	select(select: any): this {
		const next = toProjection(select);
		if (next) this.projection = { ...(this.projection || {}), ...next };
		return this;
	}
	sort(sort: any): this {
		const next = toSort(sort);
		if (next) this.sorting = { ...(this.sorting || {}), ...next };
		return this;
	}
	limit(n: any): this {
		this.limitTo = Number(n) || 0;
		return this;
	}
	skip(n: any): this {
		this.skipTo = Number(n) || 0;
		return this;
	}
	lean(value: any = true): this {
		this.isLean = value !== false;
		return this;
	}
	where(filter: Filter): this {
		this.filter = { ...this.filter, ...filter };
		return this;
	}
	populate(path: PopulateOption | PopulateOption[], select?: any): this {
		this.populates.push(...toPopulateList(path, select));
		return this;
	}
	/** Batas waktu kueri diatur di sambungan; tetap diterima agar pemanggil tidak berubah. */
	maxTimeMS(_ms: number): this {
		return this;
	}
	orFail(error?: Error | (() => Error)): this {
		this.failure = typeof error === 'function' ? error() : error || new Error('Data tidak ditemukan');
		return this;
	}

	get findOptions(): FindOptions {
		return { sort: this.sorting, limit: this.limitTo, skip: this.skipTo };
	}

	/** Filter sesuai tipe skema. */
	castedFilter(): Filter {
		return castFilter(this.model.schema.root, this.filter);
	}

	/** Bentuk hasil akhir: pilih kolom, isi rujukan, lalu bungkus menjadi dokumen bila perlu. */
	async shape(rows: any[]): Promise<any[]> {
		const { projection, model } = this;
		const picked = projection ? rows.map((r) => projectDoc(r, projection)) : rows;
		const out = this.isLean ? picked : picked.map((r) => model.wrap(r, projection));
		if (this.populates.length) await populateDocs(model, out, this.populates, this.isLean);
		return out;
	}

	async exec(): Promise<T> {
		const coll = await this.model.ready();
		const result = await this.run(this, coll);
		if (this.failure && (result === null || (Array.isArray(result) && result.length === 0))) throw this.failure;
		return result;
	}

	then<A = T, B = never>(ok?: ((value: T) => A | PromiseLike<A>) | null, fail?: ((reason: any) => B | PromiseLike<B>) | null): Promise<A | B> {
		return this.exec().then(ok, fail);
	}
	catch<B = never>(fail?: ((reason: any) => B | PromiseLike<B>) | null): Promise<T | B> {
		return this.exec().catch(fail);
	}
	finally(done?: (() => void) | null): Promise<T> {
		return this.exec().finally(done);
	}

	async *[Symbol.asyncIterator](): AsyncIterator<any> {
		yield* (await this.exec()) as any;
	}
}

// ── Model ──

export interface ModelStatic {
	new (data?: any): any;
	modelName: string;
	schema: Schema;
	db: Connection;
	collection: Collection;
	ready(): Promise<Collection>;
	wrap(row: any, projection?: Record<string, any> | null): any;
	hydrate(row: any): any;
	find(filter?: any, projection?: any, options?: any): Query<any[]>;
	findOne(filter?: any, projection?: any, options?: any): Query<any>;
	findById(id: any, projection?: any, options?: any): Query<any>;
	findOneAndUpdate(filter: any, update?: any, options?: any): Query<any>;
	findByIdAndUpdate(id: any, update?: any, options?: any): Query<any>;
	findOneAndDelete(filter: any, options?: any): Query<any>;
	findByIdAndDelete(id: any, options?: any): Query<any>;
	updateOne(filter: any, update: any, options?: any): Query<UpdateResult>;
	updateMany(filter: any, update: any, options?: any): Query<UpdateResult>;
	replaceOne(filter: any, doc: any, options?: any): Query<UpdateResult>;
	deleteOne(filter?: any): Query<{ acknowledged: boolean; deletedCount: number }>;
	deleteMany(filter?: any): Query<{ acknowledged: boolean; deletedCount: number }>;
	countDocuments(filter?: any, options?: any): Query<number>;
	estimatedDocumentCount(): Query<number>;
	distinct(path: string, filter?: any): Query<any[]>;
	exists(filter: any): Query<{ _id: ObjectId } | null>;
	create(doc: any[], options?: any): Promise<any[]>;
	create(doc?: any): Promise<any>;
	insertMany(docs: any[], options?: any): Promise<any[]>;
	bulkWrite(operations: any[]): Promise<any>;
	aggregate<R = any>(pipeline: any[]): Promise<R[]>;
	createIndexes(): Promise<void>;
	init(): Promise<void>;
}
export interface UpdateResult {
	acknowledged: boolean;
	matchedCount: number;
	modifiedCount: number;
	upsertedCount: number;
	upsertedId: any;
}
export type Model<_T = any> = ModelStatic;

/** Nama koleksi bawaan dari nama model. */
function collectionName(model: string): string {
	const name = model.toLowerCase();
	if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
	if (/(ss|sh|ch|x)$/.test(name)) return `${name}es`;
	return name.endsWith('s') ? name : `${name}s`;
}

function createModel(conn: Connection, name: string, schema: Schema, collection?: string): ModelStatic {
	const described = schema.describe();
	const table = collection || schema.options.collection || collectionName(name);
	let known: Collection | null = null;

	const first = (rows: any[]) => rows[0] ?? null;
	const byId = (id: any) => ({ _id: id === undefined ? null : id });

	const M = class extends Document {
		static modelName = name;
		static schema = schema;
		static db = conn;

		static get collection(): Collection {
			const coll = conn.db.collection(table);
			if (coll !== known) {
				coll.describe(described.kinds, [...described.indexes], described.arrays);
				known = coll;
			}
			return coll;
		}

		static async ready(): Promise<Collection> {
			await conn.asPromise();
			return this.collection;
		}

		static wrap(row: any, projection?: Record<string, any> | null) {
			const saved = clone(row);
			// `$slice` saja tidak membatasi kolom lain
			const keys = projection ? Object.keys(projection).filter((k) => k !== '_id' && !(isPlainObject(projection[k]) && '$slice' in projection[k])) : [];
			const idOnly = !!projection && Object.keys(projection).length === 1 && !!projection._id;
			const including = idOnly || (keys.length > 0 && keys.some((k) => projection![k]));
			const wanted = (path: string) =>
				including ? keys.some((k) => k === path || path.startsWith(`${k}.`) || k.startsWith(`${path}.`)) : !keys.some((k) => k === path || path.startsWith(`${k}.`));
			const partial = idOnly || keys.length > 0;
			fillDefaults(schema.root, row, partial ? wanted : undefined);
			return new (this as any)(row, { saved, partial });
		}

		static hydrate(row: any) {
			return this.wrap(clone(row));
		}

		static find(filter?: any, projection?: any, options?: any) {
			return new Query<any[]>(this as any, filter, async (q, coll) => q.shape(await coll.fetch(q.castedFilter(), q.findOptions)), { ...options, projection: projection || options?.projection });
		}

		static findOne(filter?: any, projection?: any, options?: any) {
			return new Query<any>(this as any, filter, async (q, coll) => first(await q.shape(await coll.fetch(q.castedFilter(), { ...q.findOptions, limit: 1 }))), { ...options, projection: projection || options?.projection });
		}

		static findById(id: any, projection?: any, options?: any) {
			return this.findOne(byId(id), projection, options);
		}

		static findOneAndUpdate(filter: any, update: any = {}, options: any = {}) {
			const wantsNew = options.new === true || options.returnDocument === 'after' || options.returnOriginal === false;
			return new Query<any>(
				this as any,
				filter,
				async (q, coll) => {
					const r = await coll.findOneAndChange(q.castedFilter(), castUpdate(schema, update, { ...options, model: name }), {
						upsert: options.upsert,
						sort: q.sorting,
						arrayFilters: options.arrayFilters,
						onInsert: this.onInsert(filter, update, options),
					});
					const row = wantsNew ? r.after : r.before;
					const value = row ? first(await q.shape([row])) : null;
					if (!options.includeResultMetadata && !options.rawResult) return value;
					return { value, ok: 1, lastErrorObject: { updatedExisting: !!r.before, n: r.after ? 1 : 0, ...(r.upsertedId !== undefined ? { upserted: r.upsertedId } : {}) } };
				},
				options,
			);
		}

		/** Dokumen baru dari upsert tetap mendapat nilai bawaan skema. */
		private static onInsert(filter: any, update: any, options: any) {
			return (doc: any) => {
				// Yang ditulis pemanggil dibiarkan apa adanya, termasuk objek kosong
				const written = new Set(Object.keys(filter || {}));
				for (const key of Object.keys(update || {})) {
					if (!key.startsWith('$')) written.add(key);
					else for (const path of Object.keys(update[key] || {})) written.add(path);
				}
				if (options.setDefaultsOnInsert !== false) fillDefaults(schema.root, doc, (path) => !written.has(path));
				doc.__v ??= 0;
			};
		}

		static findByIdAndUpdate(id: any, update?: any, options?: any) {
			return this.findOneAndUpdate(byId(id), update, options);
		}

		static findOneAndDelete(filter: any, options: any = {}) {
			return new Query<any>(
				this as any,
				filter,
				async (q, coll) => {
					const row = await coll.findOneAndDelete(q.castedFilter(), { sort: q.sorting });
					return row ? first(await q.shape([row])) : null;
				},
				options,
			);
		}

		static findByIdAndDelete(id: any, options?: any) {
			return this.findOneAndDelete(byId(id), options);
		}

		private static change(many: boolean, filter: any, update: any, options: any = {}) {
			return new Query<UpdateResult>(this as any, filter, (q, coll) => {
				const cast = castUpdate(schema, update, { ...options, model: name });
				const extra = { upsert: options.upsert, arrayFilters: options.arrayFilters, onInsert: this.onInsert(filter, update, options) };
				return many ? coll.updateMany(q.castedFilter(), cast, extra) : coll.updateOne(q.castedFilter(), cast, extra);
			});
		}

		static updateOne(filter: any, update: any, options?: any) {
			return this.change(false, filter, update, options);
		}

		static updateMany(filter: any, update: any, options?: any) {
			return this.change(true, filter, update, options);
		}

		static replaceOne(filter: any, doc: any, options: any = {}) {
			return new Query<UpdateResult>(this as any, filter, (q, coll) => {
				const { _id, ...rest } = new (this as any)(doc).toObject();
				return coll.replaceOne(q.castedFilter(), rest, options);
			});
		}

		static deleteMany(filter?: any) {
			return new Query<any>(this as any, filter, (q, coll) => coll.deleteMany(q.castedFilter()));
		}

		static countDocuments(filter?: any, options?: any) {
			return new Query<number>(this as any, filter, (q, coll) => coll.countDocuments(q.castedFilter(), { limit: q.limitTo || undefined }), options);
		}

		static estimatedDocumentCount() {
			return this.countDocuments({});
		}

		static distinct(path: string, filter?: any) {
			return new Query<any[]>(this as any, filter, (q, coll) => coll.distinct(path, q.castedFilter()));
		}

		static exists(filter: any) {
			return new Query<any>(this as any, filter, async (q, coll) => {
				const row = first(await coll.fetch(q.castedFilter(), { limit: 1, projection: { _id: 1 } }));
				return row ? { _id: row._id } : null;
			});
		}

		static async create(docs?: any, _options?: any) {
			if (Array.isArray(docs)) {
				const out: any[] = [];
				for (const d of docs) out.push(await new (this as any)(d).save());
				return out;
			}
			return new (this as any)(docs).save();
		}

		static async insertMany(docs: any[], _options?: any) {
			const now = new Date();
			const made = (Array.isArray(docs) ? docs : [docs]).map((d) => new (this as any)(d));
			for (const doc of made) {
				if (schema.options.timestamps) {
					doc.createdAt ??= now;
					doc.updatedAt ??= now;
				}
				doc.__v ??= 0;
			}
			const rows = made.map((d) => minimize(d.checked()));
			const coll = await this.ready();
			await coll.insertMany(rows);
			made.forEach((d, i) => (d[STATE].saved = clone(rows[i])));
			return made;
		}

		static async bulkWrite(operations: any[]) {
			const coll = await this.ready();
			return coll.bulkWrite(
				operations.map((item) => {
					const op = Object.keys(item)[0];
					const a = item[op];
					if (op === 'insertOne') return { insertOne: { document: minimize(new (this as any)(a.document).checked()) } };
					return { [op]: { ...a, filter: castFilter(schema.root, a.filter), ...(a.update ? { update: castUpdate(schema, a.update) } : {}) } };
				}),
			);
		}

		static async aggregate(pipeline: any[]) {
			return (await this.ready()).aggregate(pipeline).toArray();
		}

		static async createIndexes() {
			await (await this.ready()).ensure();
		}

		static init() {
			return this.createIndexes();
		}
	};
	// `deleteOne` ada juga di dokumen, jadi versi modelnya dipasang terpisah
	(M as any).deleteOne = (filter?: any) => new Query<any>(M as any, filter, (q, coll) => coll.deleteOne(q.castedFilter()));
	Object.defineProperty(M, 'name', { value: name });
	return M as unknown as ModelStatic;
}

// ── Sambungan ──

export class Connection {
	readonly models: Record<string, ModelStatic> = {};
	private client: Client | null = null;
	private databaseName = '';
	private children = new Map<string, Connection>();
	private waiting: { promise: Promise<Connection>; resolve: (c: Connection) => void } | null = null;
	/** 0 = putus, 1 = tersambung, 2 = sedang menyambung */
	readyState: 0 | 1 | 2 = 0;

	constructor(private parent: Connection | null = null, name = '') {
		this.databaseName = name;
	}

	get name(): string {
		return this.databaseName;
	}

	get db(): Db {
		return this.getClient().db(this.databaseName);
	}

	getClient(): Client {
		const client = this.parent ? this.parent.getClient() : this.client;
		if (!client) throw new Error('Database belum tersambung');
		return client;
	}

	async open(url: string, options: { dbName: string; max?: number }): Promise<this> {
		this.readyState = 2;
		const client = new Client(url, { max: options.max });
		try {
			await client.connect();
		} catch (e) {
			this.readyState = 0;
			await client.pool.end().catch(() => {});
			throw e;
		}
		this.client = client;
		this.databaseName = options.dbName;
		this.readyState = 1;
		client.startSweeper();
		for (const child of Array.from(this.children.values())) child.readyState = 1;
		this.waiting?.resolve(this);
		this.waiting = null;
		return this;
	}

	async close(): Promise<void> {
		const { client } = this;
		this.client = null;
		this.readyState = 0;
		for (const child of Array.from(this.children.values())) child.readyState = 0;
		await client?.close();
	}

	/** Kueri sebelum tersambung menunggu, paling lama satu menit. */
	async asPromise(): Promise<Connection> {
		if (this.parent) {
			await this.parent.asPromise();
			return this;
		}
		if (this.client) return this;
		if (!this.waiting) {
			let resolve!: (c: Connection) => void;
			this.waiting = { promise: new Promise<Connection>((ok) => (resolve = ok)), resolve };
		}
		let timer: NodeJS.Timeout | undefined;
		const late = new Promise<never>((_, fail) => {
			timer = setTimeout(() => fail(new Error('Database belum tersambung setelah 60 detik')), 60_000);
		});
		try {
			return await Promise.race([this.waiting.promise, late]);
		} finally {
			clearTimeout(timer);
		}
	}

	useDb(name: string, _options?: any): Connection {
		if (this.parent) return this.parent.useDb(name);
		if (name === this.databaseName) return this;
		let child = this.children.get(name);
		if (!child) {
			child = new Connection(this, name);
			child.readyState = this.readyState;
			this.children.set(name, child);
		}
		return child;
	}

	collection(name: string): Collection {
		return this.db.collection(name);
	}

	dropDatabase(): Promise<void> {
		return this.db.dropDatabase();
	}

	model(name: string, schema?: Schema, collection?: string): ModelStatic {
		if (!schema) {
			const found = this.models[name];
			if (!found) throw new Error(`Model ${name} belum didaftarkan`);
			return found;
		}
		if (this.models[name]) throw new Error(`Model ${name} sudah didaftarkan`);
		return (this.models[name] = createModel(this, name, schema, collection));
	}
}

export { isPlainObject };
