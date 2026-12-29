// Uji denyut database di PostgreSQL sementara (UJI_DATABASE_URL, lihat database-uji.mts).
import pg from 'pg';
import { Client } from '../../db/pg';
import { beat, getHeartbeatTargets, runHeartbeat } from '../../server/services/db-heartbeat';
import { createTestDatabase } from './database-uji.mts';

let fail = 0;
const t = (name: string, ok: boolean, info = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name} ${info}`);
	if (!ok) fail++;
};
const [main, backup] = await Promise.all([createTestDatabase(), createTestDatabase()]);
const env = { DATABASE_URL: main.url, DATABASE_BACKUP_URL: backup.url, DB_SYNC_MAIN_URL: '' } as any;
const targets = getHeartbeatTargets(env);
t('utama dan cadangan ikut', targets.map((x) => x.name).join() === 'utama,cadangan');
t('alamat yang sama tidak dobel', getHeartbeatTargets({ ...env, DB_SYNC_MAIN_URL: backup.url }).length === 2);

const c = new pg.Client(backup.url);
await c.connect();
const results = await runHeartbeat(targets);
t('keduanya aktif', results.length === 2 && results.every((r) => r.ok), JSON.stringify(results));
t('baris terhapus lagi', (await c.query('select count(*)::int n from public.db_heartbeat')).rows[0].n === 0);
await c.query("insert into public.db_heartbeat values ('lama', now() - interval '2 days')");
await beat(targets[1]);
t('sisa lama ikut dibersihkan', (await c.query('select count(*)::int n from public.db_heartbeat')).rows[0].n === 0);
t('tabel tertutup untuk akun lain', (await c.query("select relrowsecurity r from pg_class where oid = 'public.db_heartbeat'::regclass")).rows[0].r === true);
t('koneksi selalu ditutup', (await c.query('select count(*)::int n from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()')).rows[0].n === 0);
await c.end();

const app = new Client(backup.url);
t('tidak dianggap database aplikasi', (await app.databaseNames()).length === 0);
await app.close();
const bad = await beat({ name: 'mati', url: 'postgres://uji@127.0.0.1:1/x' });
t('database mati dilaporkan gagal, tidak melempar galat', !bad.ok && !!bad.error, bad.error);

await Promise.all([main.stop(), backup.stop()]);
console.log(fail ? `${fail} GAGAL` : 'SEMUA LULUS');
process.exit(fail ? 1 : 0);
