/**
 * Penyimpanan dokumen di PostgreSQL.
 *
 * Satu database aplikasi = satu schema PostgreSQL (situs utama dan tiap komunitas terpisah).
 * Satu koleksi = satu tabel: `seq` (urutan masuk), `id`, dan `doc` (json, urutan kolom terjaga).
 * Filter sederhana dijalankan SQL; sisanya disaring ulang di memori oleh `matches`.
 */
import pg from 'pg';
import { matches, valuesAt, type Filter } from './match';
import { projectDoc, runPipeline, sortDocs } from './aggregate';
import { FieldKinds, SAFE_PATH, extractSql, fieldSql, ident, literal, storedName, type FieldKind } from './fields';
import { compileGroup } from './group';
import { sqlRegex } from './regex';
import { applyUpdate, seedFromFilter, type UpdateContext } from './update';
import { ObjectId, clone, decode, encode, isPlainObject, keyOf } from './values';

export interface IndexSpec {
	key: Record<string, any>;
	name?: string;
	unique?: boolean;
	sparse?: boolean;
	expireAfterSeconds?: number;
}

export interface FindOptions {
	projection?: Record<string, any> | null;
	sort?: Record<string, any> | null;
	limit?: number;
	skip?: number;
}

type Runner = Pick<pg.ClientBase, 'query'>;

// json dibiarkan mentah agar `null` di dalam dokumen beda dengan kolom yang tidak ada
const RAW_JSON: pg.CustomTypesConfig = {
	getTypeParser: (oid: number, format?: any) => (oid === 114 || oid === 3802 ? (v: any) => v : pg.types.getTypeParser(oid, format)) as any,
};

export class DuplicateKeyError extends Error {
	code = 11000;
	keyPattern: Record<string, any>;
	keyValue: Record<string, any>;
	constructor(table: string, index: string, keyPattern: Record<string, any>, keyValue: Record<string, any>) {
		super(`E11000 duplicate key error: ${table} index: ${index} dup key: ${JSON.stringify(keyValue)}`);
		this.name = 'DuplicateKeyError';
		this.keyPattern = keyPattern;
		this.keyValue = keyValue;
	}
}

const isMissingTable = (e: any) => e?.code === '42P01' || e?.code === '3F000';

export const docKey = (id: any): string => (id instanceof ObjectId ? id.hex : `s:${typeof id === 'string' ? id : keyOf(id)}`);

// ── Filter ke SQL ──

function sqlValue(value: any, kind: FieldKind): string | number | undefined {
	if (kind === 'string') return typeof value === 'string' && !value.includes('\u0000') ? value : undefined;
	if (kind === 'number') return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
	if (kind === 'boolean') return typeof value === 'boolean' ? String(value) : undefined;
	if (kind === 'date') return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : undefined;
	return value instanceof ObjectId ? value.hex : undefined;
}

interface Compiled {
	sql: string;
	/** SQL sudah persis sama maknanya, tidak perlu disaring ulang */
	exact: boolean;
}
const EVERYTHING: Compiled = { sql: 'true', exact: true };
const UNKNOWN: Compiled = { sql: 'true', exact: false };

export function compileFilter(filter: Filter | null | undefined, kinds: FieldKinds, params: any[]): Compiled {
	if (!filter) return EVERYTHING;
	const parts: Compiled[] = Object.keys(filter).map((key) => {
		const condition = filter[key];
		if (key === '$and') return joinAnd(condition.map((f: Filter) => compileFilter(f, kinds, params)));
		if (key === '$or') {
			const own: any[] = [];
			const children: Compiled[] = condition.map((f: Filter) => compileFilter(f, kinds, own));
			if (children.length === 0) return { sql: 'false', exact: true };
			if (children.some((c) => c.sql === 'true')) return children.every((c) => c.exact) ? EVERYTHING : UNKNOWN;
			// Parameter anak dinomori ulang setelah pasti dipakai
			const offset = params.length;
			params.push(...own);
			return { sql: `(${children.map((c) => c.sql.replace(/\$(\d+)(?!\w)/g, (_, n) => `$${Number(n) + offset}`)).join(' or ')})`, exact: children.every((c) => c.exact) };
		}
		if (key.startsWith('$')) return UNKNOWN;
		return compileField(key, condition, kinds, params);
	});
	return joinAnd(parts);
}

function joinAnd(parts: Compiled[]): Compiled {
	const used = parts.filter((p) => p.sql !== 'true');
	return { sql: used.length ? used.map((p) => p.sql).join(' and ') : 'true', exact: parts.every((p) => p.exact) };
}

function compileField(path: string, condition: any, kinds: FieldKinds, params: any[]): Compiled {
	const isId = path === '_id';
	const kind = isId ? 'id' : kinds.get(path);
	if (!kind || !SAFE_PATH.test(path)) return UNKNOWN;
	const expr = isId ? 'id' : fieldSql(path, kind, kinds);
	const add = (v: any) => {
		params.push(v);
		return `$${params.length}`;
	};
	const cast = kind === 'number' ? '::float8' : '::text';
	const toValue = (v: any) => (isId ? (v === null || v === undefined || v instanceof RegExp || (isPlainObject(v) && Object.keys(v).some((k) => k.startsWith('$'))) ? undefined : docKey(v)) : sqlValue(v, kind));
	const equals = (v: any, negate: boolean): Compiled => {
		if (v === null || v === undefined) return { sql: `${expr} is ${negate ? 'not ' : ''}null`, exact: true };
		const value = toValue(v);
		if (value === undefined) return UNKNOWN;
		return { sql: negate ? `${expr} is distinct from ${add(value)}${cast}` : `${expr} = ${add(value)}${cast}`, exact: true };
	};
	const inList = (list: any[], negate: boolean): Compiled => {
		const hasNull = list.some((v) => v === null || v === undefined);
		const values = list.filter((v) => v !== null && v !== undefined).map(toValue);
		if (values.some((v) => v === undefined)) return UNKNOWN;
		const any = `${expr} = any(${add(values)}${cast}[])`;
		if (negate) return { sql: hasNull ? `(${expr} is not null and not ${any})` : `(${expr} is null or not ${any})`, exact: true };
		return { sql: hasNull ? `(${expr} is null or ${any})` : any, exact: true };
	};
	const pattern = (source: any, options?: any): Compiled => {
		const re = source instanceof RegExp ? source : null;
		const flags = re && options === undefined ? re.flags : options ?? '';
		const sql = kind === 'string' && typeof flags === 'string' && (re || typeof source === 'string') ? sqlRegex(re ? re.source : source, flags) : null;
		return sql === null ? UNKNOWN : { sql: `${expr} ~ ${add(sql)}::text`, exact: true };
	};
	if (condition instanceof RegExp) return pattern(condition);
	if (!isPlainObject(condition) || !Object.keys(condition).some((k) => k.startsWith('$'))) {
		return isPlainObject(condition) ? UNKNOWN : equals(condition, false);
	}
	return joinAnd(
		Object.keys(condition).map((op): Compiled => {
			const arg = condition[op];
			switch (op) {
				case '$eq':
					return equals(arg, false);
				case '$ne':
					return equals(arg, true);
				case '$in':
					return Array.isArray(arg) ? inList(arg, false) : UNKNOWN;
				case '$nin':
					return Array.isArray(arg) ? inList(arg, true) : UNKNOWN;
				case '$gt':
				case '$gte':
				case '$lt':
				case '$lte': {
					if (isId && !(arg instanceof ObjectId)) return UNKNOWN;
					const value = isId ? arg.hex : sqlValue(arg, kind);
					if (value === undefined) return UNKNOWN;
					const sign = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' }[op];
					return { sql: `${expr}${kind === 'number' ? '' : ' collate "C"'} ${sign} ${add(value)}${cast}`, exact: !isId };
				}
				case '$exists':
					if (isId) return arg ? EVERYTHING : { sql: 'false', exact: true };
					return { sql: `(doc #> ${literal(`{${path.split('.').join(',')}}`)}) is ${arg ? 'not ' : ''}null`, exact: true };
				case '$regex':
					return pattern(arg, condition.$options);
				case '$options':
					return condition.$regex === undefined ? UNKNOWN : EVERYTHING;
				default:
					return UNKNOWN;
			}
		}),
	);
}

/** Urutan yang bisa dikerjakan SQL; `null` bila ada jalur yang tidak pasti bernilai tunggal. */
function compileSort(sort: Record<string, any> | null | undefined, kinds: FieldKinds): string | null {
	if (!sort || Object.keys(sort).length === 0) return 'seq';
	const parts: string[] = [];
	for (const path of Object.keys(sort)) {
		const kind = path === '_id' ? 'id' : kinds.get(path);
		if (!kind || !SAFE_PATH.test(path)) return null;
		const down = sort[path] === -1 || sort[path] === 'desc' || sort[path] === 'descending';
		const expr = path === '_id' ? 'id' : fieldSql(path, kind, kinds);
		parts.push(`${expr}${kind === 'number' ? '' : ' collate "C"'} ${down ? 'desc nulls last' : 'asc nulls first'}`);
	}
	return [...parts, 'seq'].join(', ');
}

/** Kolom tingkat atas yang dibaca pipeline sampai `$group` pertama; `null` bila butuh dokumen utuh. */
function neededFields(stages: any[]): Set<string> | null {
	const fields = new Set<string>();
	const fromExpr = (e: any): boolean => {
		if (typeof e === 'string') {
			if (e.startsWith('$$ROOT') || e.startsWith('$$CURRENT')) return false;
			if (e.startsWith('$') && !e.startsWith('$$')) fields.add(e.slice(1).split('.')[0]);
			return true;
		}
		if (Array.isArray(e)) return e.every(fromExpr);
		if (isPlainObject(e)) return Object.values(e).every(fromExpr);
		return true;
	};
	const fromFilter = (f: any): boolean =>
		Object.keys(f).every((k) => {
			if (k === '$and' || k === '$or' || k === '$nor') return f[k].every(fromFilter);
			if (k.startsWith('$')) return false;
			fields.add(k.split('.')[0]);
			return true;
		});
	for (const stage of stages) {
		const op = Object.keys(stage)[0];
		if (op === '$match') {
			if (!fromFilter(stage[op])) return null;
		} else if (op === '$sort') Object.keys(stage[op]).forEach((k) => fields.add(k.split('.')[0]));
		else if (op === '$unwind') {
			if (!fromExpr(typeof stage[op] === 'string' ? stage[op] : stage[op].path)) return null;
		} else if (op === '$limit' || op === '$skip') continue;
		else if (op === '$count') return fields;
		else if (op === '$group') return fromExpr(stage[op]) ? fields : null;
		else return null;
	}
	return null;
}

// ── Koneksi ──

export class Client {
	readonly pool: pg.Pool;
	private dbs = new Map<string, Db>();
	private ready: Promise<void> | null = null;
	private sweeper: NodeJS.Timeout | null = null;
	readonly expiring = new Map<string, { coll: Collection; path: string; seconds: number }>();

	constructor(url: string, options: { max?: number } = {}) {
		this.pool = new pg.Pool({
			connectionString: url,
			max: options.max ?? 10,
			connectionTimeoutMillis: 10_000,
			idleTimeoutMillis: 30_000,
			types: RAW_JSON,
		});
		// Koneksi menganggur yang putus tidak boleh mematikan proses
		this.pool.on('error', (e) => console.error('[db] koneksi menganggur terputus:', e.message));
	}

	connect(): Promise<this> {
		this.ready ||= this.prepare().catch((e) => {
			this.ready = null;
			throw e;
		});
		return this.ready.then(() => this);
	}

	private async prepare(): Promise<void> {
		// Angka dibaca lewat fungsi agar nilai yang bukan angka menjadi kosong, bukan galat
		await this.pool.query(`
			do $do$ begin
				perform pg_advisory_xact_lock(727301);
				if to_regprocedure('public.doc_number(json,text[])') is null then
					create function public.doc_number(d json, p text[]) returns float8 language sql immutable parallel safe
					as $fn$ select case when json_typeof(d #> p) = 'number' then (d #>> p)::float8 end $fn$;
				end if;
			end $do$`);
	}

	db(name: string): Db {
		let db = this.dbs.get(name);
		if (!db) this.dbs.set(name, (db = new Db(this, name)));
		return db;
	}

	/** Semua database aplikasi (schema) di server ini. */
	async databaseNames(): Promise<string[]> {
		await this.connect();
		const r = await this.pool.query("select nspname from pg_namespace where nspname !~ '^pg_' and nspname not in ('information_schema', 'public') order by nspname");
		return r.rows.map((x) => x.nspname);
	}

	/** Ukuran seluruh database di server ini, dalam byte. */
	async totalSize(): Promise<number> {
		await this.connect();
		return Number((await this.pool.query('select pg_database_size(current_database()) as n')).rows[0].n);
	}

	/** Hapus dokumen kedaluwarsa tiap menit. */
	startSweeper(intervalMs = 60_000): void {
		if (this.sweeper) return;
		this.sweeper = setInterval(() => void this.sweepExpired().catch((e) => console.error('[db] gagal membersihkan data kedaluwarsa:', e.message)), intervalMs);
		this.sweeper.unref();
	}

	async sweepExpired(): Promise<number> {
		let removed = 0;
		for (const { coll, path, seconds } of Array.from(this.expiring.values())) {
			const limit = new Date(Date.now() - seconds * 1000).toISOString();
			const r = await coll.query(`delete from ${coll.table} where ${fieldSql(path, 'date', coll.kinds)} collate "C" < $1`, [limit]);
			removed += r.rowCount || 0;
		}
		return removed;
	}

	async transaction<T>(work: (c: pg.PoolClient) => Promise<T>): Promise<T> {
		const c = await this.pool.connect();
		try {
			await c.query('begin');
			const result = await work(c);
			await c.query('commit');
			return result;
		} catch (e) {
			await c.query('rollback').catch(() => {});
			throw e;
		} finally {
			c.release();
		}
	}

	async close(): Promise<void> {
		if (this.sweeper) clearInterval(this.sweeper);
		this.sweeper = null;
		await this.pool.end();
	}
}

export class Db {
	private collections = new Map<string, Collection>();
	private schemaReady: Promise<unknown> | null = null;

	constructor(readonly client: Client, readonly databaseName: string) {}

	get schema(): string {
		return ident(this.databaseName);
	}

	collection<_T = any>(name: string): Collection {
		let coll = this.collections.get(name);
		if (!coll) this.collections.set(name, (coll = new Collection(this, name)));
		return coll;
	}

	ensureSchema(): Promise<unknown> {
		this.schemaReady ||= this.client
			.connect()
			.then(() => this.client.transaction(async (c) => {
				await c.query('select pg_advisory_xact_lock(727302)');
				await c.query(`create schema if not exists ${this.schema}`);
			}))
			.catch((e) => {
				this.schemaReady = null;
				throw e;
			});
		return this.schemaReady;
	}

	async collectionNames(): Promise<string[]> {
		await this.client.connect();
		const r = await this.client.pool.query('select tablename from pg_tables where schemaname = $1 order by tablename collate "C"', [this.databaseName]);
		return r.rows.map((x) => x.tablename);
	}

	listCollections(_filter?: any, _options?: any) {
		return { toArray: async () => (await this.collectionNames()).map((name) => ({ name, type: 'collection' })) };
	}

	async dropDatabase(): Promise<void> {
		await this.client.connect();
		await this.client.pool.query(`drop schema if exists ${this.schema} cascade`);
		this.forget();
	}

	/** Tabel atau schema mungkin sudah tidak ada; periksa lagi sebelum dipakai. */
	forget(): void {
		this.schemaReady = null;
		for (const coll of Array.from(this.collections.values())) coll.forget();
	}

	async ping(): Promise<void> {
		await this.client.pool.query('select 1');
	}

	/** Ukuran untuk halaman pemantauan. */
	async stats(): Promise<{ collections: number; objects: number; dataSize: number; storageSize: number; indexes: number; indexSize: number }> {
		await this.client.connect();
		const r = await this.client.pool.query(
			`select count(*)::int as collections, coalesce(sum(greatest(c.reltuples, 0)), 0)::float8 as objects,
				coalesce(sum(pg_table_size(c.oid)), 0)::float8 as data, coalesce(sum(pg_indexes_size(c.oid)), 0)::float8 as idx,
				(select count(*)::int from pg_indexes where schemaname = $1) as indexes
			from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = $1 and c.relkind = 'r'`,
			[this.databaseName],
		);
		const x = r.rows[0];
		return { collections: x.collections, objects: x.objects, dataSize: x.data, storageSize: x.data, indexes: x.indexes, indexSize: x.idx };
	}
}

export class Cursor implements AsyncIterable<any> {
	constructor(private coll: Collection, private filter: Filter, private options: FindOptions = {}) {}
	sort(sort: Record<string, any>) {
		this.options.sort = sort;
		return this;
	}
	limit(n: number) {
		this.options.limit = n;
		return this;
	}
	skip(n: number) {
		this.options.skip = n;
		return this;
	}
	project(projection: Record<string, any>) {
		this.options.projection = projection;
		return this;
	}
	toArray(): Promise<any[]> {
		return this.coll.fetch(this.filter, this.options);
	}
	/** Dibaca per bagian supaya koleksi besar tidak masuk memori sekaligus. */
	async *[Symbol.asyncIterator]() {
		if (this.options.sort || this.options.skip || this.options.limit) {
			yield* await this.toArray();
			return;
		}
		yield* this.coll.stream(this.filter, this.options.projection);
	}
}

export class Collection {
	kinds: FieldKinds = new FieldKinds();
	/** Jalur yang melewati array: indeks uniknya dijaga `guardArrays`, bukan oleh PostgreSQL */
	private arrays = new Set<string>();
	private specs: IndexSpec[] = [];
	private readyPromise: Promise<unknown> | null = null;

	constructor(readonly db: Db, readonly name: string) {}

	get collectionName() {
		return this.name;
	}
	get table(): string {
		return `${this.db.schema}.${ident(this.name)}`;
	}

	/** Dipanggil model saat didaftarkan. */
	describe(kinds: FieldKinds, indexes: IndexSpec[], arrays: Set<string> = new Set()): void {
		this.kinds = kinds;
		this.arrays = arrays;
		this.specs = indexes;
		this.readyPromise = null;
	}

	forget(): void {
		this.readyPromise = null;
	}

	ensure(): Promise<unknown> {
		this.readyPromise ||= this.create().catch((e) => {
			this.readyPromise = null;
			throw e;
		});
		return this.readyPromise;
	}

	private async create(): Promise<void> {
		await this.db.ensureSchema();
		const { pool } = this.db.client;
		const exists = (await pool.query('select to_regclass($1) as t', [this.table])).rows[0].t;
		if (!exists) {
			await this.db.client.transaction(async (c) => {
				await c.query('select pg_advisory_xact_lock(727302)');
				await c.query(`create table if not exists ${this.table} (seq bigint generated by default as identity, id text primary key, doc json not null)`);
			});
		}
		if (this.kinds.stored.size) await this.addStoredColumns();
		for (const spec of this.specs) {
			// Indeks yang gagal dibuat (mis. data lama kembar) tidak boleh mematikan fitur
			await this.createIndex(spec.key, spec).catch((e) => console.error(`[db] indeks ${this.name} gagal:`, e.message));
		}
	}

	/** Kolom turunan diisi PostgreSQL sendiri dari `doc`, jadi tidak pernah berbeda dengan isinya. */
	private async addStoredColumns(): Promise<void> {
		const { pool } = this.db.client;
		const rows = (await pool.query('select attname from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped', [this.table])).rows;
		const have = new Set(rows.map((r) => r.attname));
		const missing = Array.from(this.kinds.stored).filter((p) => !have.has(storedName(p)));
		if (missing.length === 0) return;
		const columns = missing.map((p) => {
			const kind = this.kinds.get(p)!;
			return `add column if not exists ${ident(storedName(p))} ${kind === 'number' ? 'float8' : 'text'} generated always as (${extractSql(p, kind)}) stored`;
		});
		await pool.query(`alter table ${this.table} ${columns.join(', ')}`);
	}

	async query(sql: string, params: any[] = [], runner?: Runner): Promise<pg.QueryResult> {
		await this.ensure();
		try {
			return await (runner || this.db.client.pool).query(sql, params);
		} catch (e: any) {
			if (!isMissingTable(e)) throw this.translate(e);
			this.db.forget();
			if (runner) throw e;
			await this.ensure();
			return this.db.client.pool.query(sql, params);
		}
	}

	/** Transaksi pada tabel ini; diulang sekali bila tabelnya baru saja dihapus proses lain. */
	private async atomic<T>(work: (c: pg.PoolClient) => Promise<T>): Promise<T> {
		try {
			return await this.db.client.transaction(work);
		} catch (e) {
			if (!isMissingTable(e)) throw e;
			await this.ensure();
			return this.db.client.transaction(work);
		}
	}

	private translate(e: any): Error {
		if (e?.code !== '23505') return e;
		const spec = this.specs.find((s) => this.indexName(s.key) === e.constraint);
		const keyPattern = spec?.key || { _id: 1 };
		return new DuplicateKeyError(`${this.db.databaseName}.${this.name}`, Object.keys(keyPattern).map((k) => `${k}_1`).join('_'), keyPattern, { detail: String(e.detail || '').slice(0, 200) });
	}

	// ── Indeks ──

	private indexName(key: Record<string, any>): string {
		const name = `${this.name}_${Object.entries(key).map(([k, v]) => `${k.replace(/\./g, '_')}_${v === -1 ? 'd' : 'a'}`).join('_')}`;
		if (name.length <= 63) return name;
		let hash = 5381;
		for (const ch of name) hash = ((hash * 33) ^ ch.charCodeAt(0)) >>> 0;
		return `${name.slice(0, 52)}_${hash.toString(36)}`;
	}

	async createIndex(key: Record<string, any>, options: Omit<IndexSpec, 'key'> = {}): Promise<string> {
		const name = this.indexName(key);
		const paths = Object.keys(key);
		if (paths.length === 1 && paths[0] === '_id') return name;
		if (!paths.every((p) => SAFE_PATH.test(p))) throw new Error('Nama kolom indeks tidak didukung');
		if (!this.specs.some((s) => this.indexName(s.key) === name)) this.specs.push({ ...options, key });
		if (paths.some((p) => this.arrays.has(p))) return name;
		if (options.expireAfterSeconds !== undefined) this.db.client.expiring.set(`${this.table}:${paths[0]}`, { coll: this, path: paths[0], seconds: options.expireAfterSeconds });
		const columns = paths.map((p) => {
			const kind = this.kinds.get(p) || (options.expireAfterSeconds !== undefined ? 'date' : 'string');
			return `(${p === '_id' ? 'id' : fieldSql(p, kind, this.kinds)})${kind === 'number' ? '' : ' collate "C"'}${key[p] === -1 ? ' desc nulls last' : ' asc nulls first'}`;
		});
		const where = options.sparse ? ` where ${paths.map((p) => `(doc #> ${literal(`{${p.split('.').join(',')}}`)}) is not null`).join(' and ')}` : '';
		await this.db.ensureSchema();
		await this.db.client.pool.query(`create ${options.unique ? 'unique ' : ''}index if not exists ${ident(name)} on ${this.table} (${columns.join(', ')})${options.unique ? ' nulls not distinct' : ''}${where}`);
		return name;
	}

	async indexes(): Promise<IndexSpec[]> {
		return this.specs.map((s) => ({ ...s, name: this.indexName(s.key) }));
	}

	// ── Baca ──

	private async rows(filter: Filter, options: FindOptions, runner?: Runner): Promise<{ id: string; doc: any }[]> {
		const params: any[] = [];
		const where = compileFilter(filter, this.kinds, params);
		const order = compileSort(options.sort, this.kinds);
		const paged = where.exact && order !== null;
		const limit = Math.abs(options.limit || 0);
		const page = paged ? `${limit ? ` limit ${Math.floor(limit)}` : ''}${options.skip ? ` offset ${Math.max(0, Math.floor(options.skip))}` : ''}` : '';
		const r = await this.query(`select id, doc from ${this.table} where ${where.sql} order by ${order || 'seq'}${page}`, params, runner);
		let rows = r.rows.map((x) => ({ id: x.id as string, doc: decode(JSON.parse(x.doc)) }));
		if (paged) return rows;
		if (!where.exact) rows = rows.filter((x) => matches(x.doc, filter));
		if (order === null && options.sort) {
			const byDoc = new Map(rows.map((x) => [x.doc, x]));
			rows = sortDocs(rows.map((x) => x.doc), options.sort).map((d) => byDoc.get(d)!);
		}
		const start = options.skip || 0;
		return rows.slice(start, limit ? start + limit : undefined);
	}

	async fetch(filter: Filter = {}, options: FindOptions = {}): Promise<any[]> {
		const docs = (await this.rows(filter || {}, options)).map((x) => x.doc);
		const { projection } = options;
		return projection && Object.keys(projection).length ? docs.map((d) => projectDoc(d, projection)) : docs;
	}

	async *stream(filter: Filter = {}, projection?: Record<string, any> | null, size = 1000): AsyncGenerator<any> {
		let after = '-1';
		for (;;) {
			const params: any[] = [];
			const where = compileFilter(filter, this.kinds, params);
			params.push(after);
			const r = await this.query(`select seq, doc from ${this.table} where ${where.sql} and seq > $${params.length}::bigint order by seq limit ${size}`, params);
			for (const row of r.rows) {
				const doc = decode(JSON.parse(row.doc));
				if (where.exact || matches(doc, filter)) yield projection && Object.keys(projection).length ? projectDoc(doc, projection) : doc;
			}
			if (r.rows.length < size) return;
			after = String(r.rows[r.rows.length - 1].seq);
		}
	}

	find(filter: Filter = {}, options: FindOptions = {}): Cursor {
		return new Cursor(this, filter || {}, { ...options });
	}

	async findOne(filter: Filter = {}, options: FindOptions = {}): Promise<any | null> {
		return (await this.fetch(filter, { ...options, limit: 1 }))[0] ?? null;
	}

	async countDocuments(filter: Filter = {}, options: { limit?: number } = {}): Promise<number> {
		const params: any[] = [];
		const where = compileFilter(filter, this.kinds, params);
		if (!where.exact) return (await this.rows(filter, { limit: options.limit })).length;
		const n = Number((await this.query(`select count(*) as n from ${this.table} where ${where.sql}`, params)).rows[0].n);
		return options.limit ? Math.min(n, options.limit) : n;
	}

	estimatedDocumentCount(): Promise<number> {
		return this.countDocuments({});
	}

	async distinct(path: string, filter: Filter = {}): Promise<any[]> {
		const kind = this.kinds.get(path);
		const params: any[] = [];
		const where = compileFilter(filter, this.kinds, params);
		if (kind && where.exact) {
			const at = literal(`{${path.split('.').join(',')}}`);
			const r = await this.query(`select distinct (doc #> ${at})::text as v from ${this.table} where ${where.sql} and (doc #> ${at}) is not null`, params);
			return sortDocs(r.rows.map((x) => ({ v: decode(JSON.parse(x.v)) })), { v: 1 }).map((x) => x.v);
		}
		const seen = new Map<string, any>();
		for (const doc of await this.fetch(filter)) {
			for (const v of valuesAt(doc, path.split('.'))) {
				for (const item of Array.isArray(v) ? v : [v]) if (item !== undefined) seen.set(keyOf(item), item);
			}
		}
		return sortDocs(Array.from(seen.values(), (v) => ({ v })), { v: 1 }).map((x) => x.v);
	}

	aggregate(pipeline: any[]) {
		return { toArray: () => this.runAggregate(pipeline) };
	}

	private async runAggregate(pipeline: any[]): Promise<any[]> {
		const stages = [...pipeline];
		const filter: Filter = stages[0]?.$match ? stages.shift().$match : {};
		const lookup = (name: string) => this.db.collection(name).fetch({});
		const params: any[] = [];
		const where = compileFilter(filter, this.kinds, params);
		// Menghitung saja: tidak perlu membawa barisnya
		if (where.exact && stages[0]?.$count) {
			const n = await this.countDocuments(filter);
			return runPipeline(n ? [{ [stages[0].$count]: n }] : [], stages.slice(1), lookup);
		}
		const grouped = where.exact && stages[0]?.$group ? compileGroup(stages[0].$group, this.kinds, params) : null;
		if (grouped) {
			const r = await this.query(`select ${grouped.columns} from ${this.table} where ${where.sql}${grouped.by} order by min(seq)`, params);
			return runPipeline(r.rows.map(grouped.read), stages.slice(1), lookup);
		}
		const fields = neededFields(where.exact ? stages : [{ $match: filter }, ...stages]);
		if (fields && Array.from(fields).every((f) => SAFE_PATH.test(f))) {
			const names = Array.from(fields);
			const columns = names.map((f, i) => `doc -> ${literal(f)} as c${i}`);
			const r = await this.query(`select ${columns.length ? columns.join(', ') : '1 as satu'} from ${this.table} where ${where.sql} order by seq`, params);
			let docs = r.rows.map((row) => {
				const doc: any = {};
				names.forEach((f, i) => {
					const raw = row[`c${i}`];
					if (raw !== null) doc[f] = decode(JSON.parse(raw));
				});
				return doc;
			});
			if (!where.exact) docs = docs.filter((d) => matches(d, filter));
			return runPipeline(docs, stages, lookup);
		}
		return runPipeline(await this.fetch(filter), stages, lookup);
	}

	// ── Tulis ──

	/** Nilai unik di dalam array: tidak boleh dipakai dokumen lain. Pemanggil sudah di dalam transaksi. */
	private async guardArrays(docs: any[], runner: Runner): Promise<void> {
		const unique = this.specs.filter((s) => s.unique && Object.keys(s.key).some((p) => this.arrays.has(p)));
		if (unique.length === 0) return;
		await runner.query('select pg_advisory_xact_lock(hashtext($1))', [`${this.table}:unik`]);
		const all = await this.rows({}, {}, runner);
		for (const spec of unique) {
			const path = Object.keys(spec.key)[0];
			const parts = path.split('.');
			for (const doc of docs) {
				const own = new Set(valuesAt(doc, parts).flat().filter((v) => v !== undefined && v !== null).map(keyOf));
				const clash = all.some((x) => x.id !== docKey(doc._id) && valuesAt(x.doc, parts).flat().some((v) => v !== undefined && v !== null && own.has(keyOf(v))));
				if (clash) throw new DuplicateKeyError(`${this.db.databaseName}.${this.name}`, `${path}_1`, spec.key, {});
			}
		}
	}
	private get guarded(): boolean {
		return this.arrays.size > 0 && this.specs.some((s) => s.unique && Object.keys(s.key).some((p) => this.arrays.has(p)));
	}

	private async insertRows(docs: any[], runner?: Runner): Promise<void> {
		for (let i = 0; i < docs.length; i += 500) {
			const part = docs.slice(i, i + 500);
			await this.query(
				`insert into ${this.table} (id, doc) select id, doc::json from unnest($1::text[], $2::text[]) with ordinality as t(id, doc, n) order by n`,
				[part.map((d) => docKey(d._id)), part.map((d) => JSON.stringify(encode(d)))],
				runner,
			);
		}
	}

	async insertOne(doc: any): Promise<{ acknowledged: true; insertedId: any }> {
		if (doc._id === undefined) doc._id = new ObjectId();
		if (this.guarded) await this.insertMany([doc]);
		else await this.insertRows([{ _id: doc._id, ...doc }]);
		return { acknowledged: true, insertedId: doc._id };
	}

	async insertMany(docs: any[], _options: any = {}): Promise<{ acknowledged: true; insertedCount: number; insertedIds: any[] }> {
		for (const doc of docs) if (doc._id === undefined) doc._id = new ObjectId();
		if (docs.length) {
			await this.ensure();
			await this.atomic(async (c) => {
				await this.guardArrays(docs, c);
				await this.insertRows(docs.map((d) => ({ _id: d._id, ...d })), c);
			});
		}
		return { acknowledged: true, insertedCount: docs.length, insertedIds: docs.map((d) => d._id) };
	}

	/**
	 * Kunci barisnya, pastikan filternya masih cocok, lalu ubah. Dua permintaan bersamaan pada
	 * dokumen yang sama berjalan bergantian, jadi stok dan penghitung tidak saling menimpa.
	 */
	private async changeOne(
		filter: Filter,
		sort: Record<string, any> | null | undefined,
		work: (doc: any) => any | null,
		runner: Runner,
	): Promise<{ before: any; after: any | null; changed: boolean } | null> {
		const tried = new Set<string>();
		for (let round = 0; round < 5; round++) {
			const candidates = (await this.rows(filter, { sort, limit: tried.size + 1 }, runner)).filter((x) => !tried.has(x.id));
			if (candidates.length === 0) return null;
			const { id } = candidates[0];
			const locked = (await this.query(`select doc from ${this.table} where id = $1 for update`, [id], runner)).rows[0];
			const doc = locked && decode(JSON.parse(locked.doc));
			if (!doc || !matches(doc, filter)) {
				tried.add(id);
				continue;
			}
			const before = clone(doc);
			const after = work(doc);
			if (after === null) {
				await this.query(`delete from ${this.table} where id = $1`, [id], runner);
				return { before, after: null, changed: true };
			}
			const text = JSON.stringify(encode(after));
			const changed = text !== JSON.stringify(encode(before));
			if (changed) {
				await this.guardArrays([after], runner);
				await this.query(`update ${this.table} set doc = $2::json where id = $1`, [id, text], runner);
			}
			return { before, after, changed };
		}
		return null;
	}

	private updater(filter: Filter, update: any, options: any) {
		return (doc: any) => {
			applyUpdate(doc, update, { filter, arrayFilters: options.arrayFilters });
			return doc;
		};
	}

	async findOneAndChange(filter: Filter, update: any, options: { upsert?: boolean; sort?: any; arrayFilters?: Filter[]; replace?: boolean; onInsert?: (doc: any) => void } = {}): Promise<{ before: any | null; after: any | null; changed: boolean; upsertedId?: any }> {
		await this.ensure();
		const work = options.replace ? (doc: any) => ({ _id: doc._id, ...clone(update) }) : this.updater(filter, update, options);
		return this.atomic(async (c) => {
			const found = await this.changeOne(filter, options.sort, work, c);
			if (found) return found;
			if (!options.upsert) return { before: null, after: null, changed: false };
			// Dua upsert bersamaan tidak boleh sama-sama membuat dokumen baru
			await c.query('select pg_advisory_xact_lock(hashtext($1))', [this.table]);
			const again = await this.changeOne(filter, options.sort, work, c);
			if (again) return again;
			const doc = seedFromFilter(filter);
			const ctx: UpdateContext = { filter, arrayFilters: options.arrayFilters, isInsert: true };
			if (options.replace) Object.assign(doc, clone(update));
			else applyUpdate(doc, update, ctx);
			options.onInsert?.(doc);
			const { _id = new ObjectId(), ...rest } = doc;
			const inserted = { _id, ...rest };
			await this.guardArrays([inserted], c);
			await this.insertRows([inserted], c);
			return { before: null, after: inserted, changed: true, upsertedId: _id };
		});
	}

	async updateOne(filter: Filter, update: any, options: any = {}) {
		const r = await this.findOneAndChange(filter, update, options);
		const matched = r.before ? 1 : 0;
		return { acknowledged: true, matchedCount: matched, modifiedCount: matched && r.changed ? 1 : 0, upsertedCount: r.upsertedId !== undefined ? 1 : 0, upsertedId: r.upsertedId ?? null };
	}

	replaceOne(filter: Filter, doc: any, options: any = {}) {
		return this.updateOne(filter, doc, { ...options, replace: true });
	}

	async updateMany(filter: Filter, update: any, options: any = {}) {
		await this.ensure();
		const result = await this.atomic(async (c) => {
			const ids = (await this.rows(filter, {}, c)).map((x) => x.id).sort();
			let matched = 0;
			const out: { id: string; text: string }[] = [];
			for (let i = 0; i < ids.length; i += 500) {
				const r = await this.query(`select id, doc from ${this.table} where id = any($1::text[]) order by id for update`, [ids.slice(i, i + 500)], c);
				for (const row of r.rows) {
					const doc = decode(JSON.parse(row.doc));
					if (!matches(doc, filter)) continue;
					matched++;
					const old = JSON.stringify(encode(doc));
					applyUpdate(doc, update, { filter, arrayFilters: options.arrayFilters });
					const text = JSON.stringify(encode(doc));
					if (text !== old) out.push({ id: row.id, text });
				}
			}
			for (let i = 0; i < out.length; i += 500) {
				const part = out.slice(i, i + 500);
				await this.query(`update ${this.table} t set doc = v.doc::json from unnest($1::text[], $2::text[]) as v(id, doc) where t.id = v.id`, [part.map((x) => x.id), part.map((x) => x.text)], c);
			}
			return { matched, modified: out.length };
		});
		if (result.matched === 0 && options.upsert) return this.updateOne(filter, update, options);
		return { acknowledged: true, matchedCount: result.matched, modifiedCount: result.modified, upsertedCount: 0, upsertedId: null };
	}

	async findOneAndDelete(filter: Filter, options: { sort?: any } = {}): Promise<any | null> {
		await this.ensure();
		return (await this.atomic((c) => this.changeOne(filter, options.sort, () => null, c)))?.before ?? null;
	}

	async deleteOne(filter: Filter = {}) {
		return { acknowledged: true, deletedCount: (await this.findOneAndDelete(filter)) ? 1 : 0 };
	}

	async deleteMany(filter: Filter = {}) {
		const params: any[] = [];
		const where = compileFilter(filter, this.kinds, params);
		if (where.exact) {
			const r = await this.query(`delete from ${this.table} where ${where.sql}`, params);
			return { acknowledged: true, deletedCount: r.rowCount || 0 };
		}
		await this.ensure();
		return this.atomic(async (c) => {
			const ids = (await this.rows(filter, {}, c)).map((x) => x.id);
			const locked = await this.query(`select id, doc from ${this.table} where id = any($1::text[]) order by id for update`, [ids], c);
			const gone = locked.rows.filter((x) => matches(decode(JSON.parse(x.doc)), filter)).map((x) => x.id);
			await this.query(`delete from ${this.table} where id = any($1::text[])`, [gone], c);
			return { acknowledged: true, deletedCount: gone.length };
		});
	}

	async bulkWrite(operations: any[]) {
		const total = { insertedCount: 0, matchedCount: 0, modifiedCount: 0, deletedCount: 0, upsertedCount: 0 };
		for (const item of operations) {
			const op = Object.keys(item)[0];
			const a = item[op];
			if (op === 'insertOne') {
				await this.insertOne(a.document);
				total.insertedCount++;
			} else if (op === 'deleteOne' || op === 'deleteMany') total.deletedCount += (await this[op](a.filter)).deletedCount;
			else if (op === 'updateOne' || op === 'updateMany') {
				const r = await this[op](a.filter, a.update, a);
				total.matchedCount += r.matchedCount;
				total.modifiedCount += r.modifiedCount;
				total.upsertedCount += r.upsertedCount;
			} else throw new Error(`Operasi massal tidak didukung: ${op}`);
		}
		return total;
	}

	async drop(): Promise<boolean> {
		await this.db.client.connect();
		await this.db.client.pool.query(`drop table if exists ${this.table}`);
		this.forget();
		return true;
	}

	async count(): Promise<number> {
		return this.countDocuments({});
	}
}
