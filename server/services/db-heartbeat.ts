/**
 * Penjaga database: tiap hari membuka koneksi baru ke setiap database, menulis satu baris, membacanya, lalu menghapusnya.
 * Database cloud paket gratis dijeda bila lama tidak dipakai; ini menjaganya tetap aktif walau cermin per jam dimatikan.
 */
import crypto from 'node:crypto';
import pg from 'pg';
import { sendOpsAlertEmail } from './email';

const TABLE = 'public.db_heartbeat';
const RETRY_MS = 10 * 60 * 1000;
const MAX_TRIES = 4;

export interface HeartbeatTarget {
	name: string;
	url: string;
}

export interface HeartbeatResult {
	name: string;
	ok: boolean;
	ms: number;
	error?: string;
}

export function getHeartbeatTargets(env: NodeJS.ProcessEnv = process.env): HeartbeatTarget[] {
	const list: HeartbeatTarget[] = [
		{ name: 'utama', url: env.DATABASE_URL?.trim() || '' },
		{ name: 'cadangan', url: env.DATABASE_BACKUP_URL?.trim() || '' },
		{ name: 'cermin utama', url: env.DB_SYNC_MAIN_URL?.trim() || '' },
	];
	return list.filter((t, i) => t.url && list.findIndex((o) => o.url === t.url) === i);
}

/** Satu denyut: tulis, baca, hapus. Koneksinya selalu baru dan selalu ditutup. */
export async function beat(target: HeartbeatTarget): Promise<HeartbeatResult> {
	const startedAt = Date.now();
	const client = new pg.Client({ connectionString: target.url, connectionTimeoutMillis: 20_000, query_timeout: 20_000 });
	// Putus mendadak sudah tercatat lewat kueri yang gagal
	client.on('error', () => {});
	const id = crypto.randomUUID();
	try {
		await client.connect();
		await client.query(`create table if not exists ${TABLE} (id text primary key, at timestamptz not null default now())`);
		// Tanpa aturan akses berarti tertutup untuk siapa pun selain pemiliknya
		await client.query(`alter table ${TABLE} enable row level security`);
		await client.query(`insert into ${TABLE} (id) values ($1)`, [id]);
		const read = await client.query(`select id from ${TABLE} where id = $1`, [id]);
		if (read.rows[0]?.id !== id) throw new Error('Baris yang baru ditulis tidak terbaca');
		// Sekalian sisa denyut yang pernah terputus di tengah
		const gone = await client.query(`delete from ${TABLE} where id = $1 or at < now() - interval '1 day'`, [id]);
		if (!gone.rowCount) throw new Error('Baris denyut tidak terhapus');
		return { name: target.name, ok: true, ms: Date.now() - startedAt };
	} catch (e) {
		return { name: target.name, ok: false, ms: Date.now() - startedAt, error: (e as Error).message };
	} finally {
		await client.end().catch(() => {});
	}
}

let retryTimer: NodeJS.Timeout | null = null;

/** Denyut semua database. Yang gagal diulang tiap 10 menit, lalu dikirim peringatan. */
export async function runHeartbeat(targets = getHeartbeatTargets(), attempt = 1): Promise<HeartbeatResult[]> {
	if (retryTimer) clearTimeout(retryTimer);
	retryTimer = null;
	const results = await Promise.all(targets.map(beat));
	for (const r of results) {
		if (r.ok) console.log(`[DB denyut] ${r.name}: aktif (tulis, baca, hapus dalam ${r.ms} ms)`);
		else console.error(`[DB denyut] ${r.name}: GAGAL (${r.error})`);
	}
	const failed = results.filter((r) => !r.ok);
	if (failed.length === 0) return results;
	if (attempt < MAX_TRIES) {
		const again = targets.filter((t) => failed.some((f) => f.name === t.name));
		retryTimer = setTimeout(() => void runHeartbeat(again, attempt + 1), RETRY_MS);
		retryTimer.unref();
		return results;
	}
	const to = process.env.DB_SYNC_ALERT_EMAIL || process.env.EMAIL;
	if (to) {
		await sendOpsAlertEmail({
			to,
			subject: '[HMPS] Database tidak bisa dihubungi',
			text: `Gagal ${MAX_TRIES} kali berturut-turut:\n\n${failed.map((f) => `${f.name}: ${f.error}`).join('\n')}\n\nBila yang gagal database cadangan, buka dasbor penyedianya: mungkin sedang dijeda dan perlu diaktifkan lagi. Situs tetap berjalan dari database utama.`,
		}).catch((e) => console.error('[DB denyut] email peringatan gagal:', (e as Error).message));
	}
	return results;
}
