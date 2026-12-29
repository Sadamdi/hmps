/** `$group` sederhana yang bisa dihitung penuh oleh SQL, tanpa membawa barisnya ke memori. */
import { SAFE_PATH, fieldSql, type FieldKinds } from './fields';
import { ObjectId, isPlainObject } from './values';

type SqlType = 'text' | 'number' | 'boolean' | 'date' | 'id';
interface SqlExpr {
	sql: string;
	type: SqlType;
}

export interface CompiledGroup {
	columns: string;
	by: string;
	read: (row: any) => any;
}

const DATE_TOKENS: Record<string, string> = { Y: 'YYYY', m: 'MM', d: 'DD', H: 'HH24', M: 'MI', S: 'SS' };

/** Ekspresi atas kolom bernilai tunggal; `null` bila harus dihitung di memori. */
function compileExpr(expr: any, kinds: FieldKinds, params: any[]): SqlExpr | null {
	const add = (value: any, cast: string) => {
		params.push(value);
		return `$${params.length}::${cast}`;
	};
	if (typeof expr === 'number') return { sql: add(expr, 'float8'), type: 'number' };
	if (expr instanceof Date) return { sql: add(expr.toISOString(), 'timestamptz'), type: 'date' };
	if (typeof expr === 'string') {
		if (!expr.startsWith('$') || expr.startsWith('$$')) return null;
		const path = expr.slice(1);
		const kind = kinds.get(path);
		if (!kind || !SAFE_PATH.test(path)) return null;
		const sql = fieldSql(path, kind, kinds);
		if (kind === 'date') return { sql: `${sql}::timestamptz`, type: 'date' };
		return { sql, type: kind === 'string' ? 'text' : kind };
	}
	if (!isPlainObject(expr) || Object.keys(expr).length !== 1) return null;
	const op = Object.keys(expr)[0];
	const arg = expr[op];
	const only = () => compileExpr(Array.isArray(arg) ? arg[0] : arg, kinds, params);
	switch (op) {
		case '$toLong': {
			const v = only();
			if (v?.type === 'date') return { sql: `(extract(epoch from ${v.sql}) * 1000)::float8`, type: 'number' };
			return v?.type === 'number' ? { sql: `trunc(${v.sql})`, type: 'number' } : null;
		}
		case '$toDate': {
			const v = only();
			if (v?.type === 'number') return { sql: `to_timestamp(${v.sql} / 1000.0)`, type: 'date' };
			return v?.type === 'date' ? v : null;
		}
		case '$subtract':
		case '$mod': {
			const a = compileExpr(arg[0], kinds, params);
			const b = compileExpr(arg[1], kinds, params);
			if (a?.type !== 'number' || b?.type !== 'number') return null;
			return { sql: op === '$mod' ? `mod(${a.sql}::numeric, ${b.sql}::numeric)::float8` : `(${a.sql} - ${b.sql})`, type: 'number' };
		}
		case '$hour':
		case '$dayOfWeek': {
			const v = only();
			if (v?.type !== 'date') return null;
			const part = op === '$hour' ? 'hour' : 'dow';
			return { sql: `(extract(${part} from ${v.sql} at time zone 'UTC')${op === '$dayOfWeek' ? ' + 1' : ''})::float8`, type: 'number' };
		}
		case '$dateToString': {
			const v = compileExpr(arg.date, kinds, params);
			if (v?.type !== 'date' || typeof arg.format !== 'string') return null;
			if (arg.timezone !== undefined && typeof arg.timezone !== 'string') return null;
			let format = '';
			for (const [all, token] of Array.from(arg.format.matchAll(/%(.)|[^%]+/g) as Iterable<RegExpMatchArray>)) {
				if (token && !DATE_TOKENS[token]) return null;
				format += token ? DATE_TOKENS[token] : `"${all.replace(/"/g, '')}"`;
			}
			return { sql: `to_char(${v.sql} at time zone ${add(arg.timezone || 'UTC', 'text')}, ${add(format, 'text')})`, type: 'text' };
		}
		default:
			return null;
	}
}

function readSql(value: any, type: SqlType): any {
	if (value === null || value === undefined) return null;
	if (type === 'boolean') return value === true || value === 'true';
	if (type === 'date') return new Date(value);
	if (type === 'id') return new ObjectId(value);
	return type === 'number' ? Number(value) : value;
}

export function compileGroup(spec: Record<string, any>, kinds: FieldKinds, params: any[]): CompiledGroup | null {
	const start = params.length;
	const giveUp = () => {
		params.length = start;
		return null;
	};
	const { _id: id, ...fields } = spec;
	const parts: string[] = [];
	const keys: { name: string | null; type: SqlType; at: number }[] = [];
	const addKey = (name: string | null, expr: any): boolean => {
		const e = compileExpr(expr, kinds, params);
		if (!e) return false;
		keys.push({ name, type: e.type, at: parts.length });
		parts.push(e.sql);
		return true;
	};
	if (id !== null) {
		const isShape = isPlainObject(id) && !Object.keys(id).some((k) => k.startsWith('$'));
		const ok = isShape ? Object.keys(id).every((k) => addKey(k, id[k])) : addKey(null, id);
		if (!ok) return giveUp();
	}
	const values: { name: string; at: number; read: (v: any) => any }[] = [];
	for (const name of Object.keys(fields)) {
		const op = Object.keys(fields[name])[0];
		const arg = fields[name][op];
		const push = (sql: string, read: (v: any) => any) => {
			values.push({ name, at: parts.length, read });
			parts.push(sql);
		};
		if (op === '$sum' && typeof arg === 'number') {
			push('count(*)', (v) => Number(v) * arg);
			continue;
		}
		const e = compileExpr(arg, kinds, params);
		if (!e) return giveUp();
		if (op === '$sum' && e.type === 'number') push(`coalesce(sum(${e.sql}), 0)`, Number);
		else if (op === '$avg' && e.type === 'number') push(`avg(${e.sql})`, (v) => (v === null ? null : Number(v)));
		else if ((op === '$max' || op === '$min') && e.type !== 'boolean') {
			const collate = e.type === 'text' || e.type === 'id' ? ' collate "C"' : '';
			push(`${op.slice(1)}(${e.sql}${collate})`, (v) => readSql(v, e.type));
		} else if (op === '$addToSet' && e.type !== 'date') {
			push(`array_agg(distinct ${e.sql}) filter (where ${e.sql} is not null)`, (v) => (v || []).map((x: any) => readSql(x, e.type)));
		} else return giveUp();
	}
	return {
		columns: parts.map((p, i) => `${p} as k${i}`).join(', '),
		by: keys.length ? ` group by ${keys.map((_, i) => i + 1).join(', ')}` : ' having count(*) > 0',
		read: (row) => {
			const out: any = { _id: null };
			if (keys[0]?.name === null) out._id = readSql(row[`k${keys[0].at}`], keys[0].type);
			else if (keys.length) {
				out._id = {};
				for (const k of keys) {
					const v = readSql(row[`k${k.at}`], k.type);
					if (v !== null) out._id[k.name!] = v;
				}
			}
			for (const v of values) out[v.name] = v.read(row[`k${v.at}`]);
			return out;
		},
	};
}
