/**
 * Database sementara untuk pemeriksaan: dibuat saat dipanggil, dihapus lagi oleh `stop()`.
 * UJI_DATABASE_URL = PostgreSQL khusus uji di komputer sendiri (akunnya boleh membuat database). Jangan arahkan ke server.
 */
import crypto from 'node:crypto';
import pg from 'pg';

export interface TestDatabase {
	url: string;
	stop: () => Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
	const base = process.env.UJI_DATABASE_URL;
	if (!base) throw new Error('UJI_DATABASE_URL belum diisi. Contoh: postgres://uji@127.0.0.1:5432/postgres');
	const url = new URL(base);
	if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('UJI_DATABASE_URL harus menunjuk ke komputer sendiri');
	const name = `uji_${crypto.randomBytes(6).toString('hex')}`;
	const run = async (sql: string) => {
		const client = new pg.Client(base);
		await client.connect();
		try {
			await client.query(sql);
		} finally {
			await client.end();
		}
	};
	await run(`create database "${name}"`);
	url.pathname = `/${name}`;
	return { url: url.toString(), stop: () => run(`drop database if exists "${name}" with (force)`) };
}
