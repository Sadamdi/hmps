// Uji alur integrasi akun lewat HTTP: server asli di PostgreSQL memori, email ditulis ke berkas (tidak terkirim).
// UJI_DATABASE_URL = folder yang punya node_modules/PostgreSQL uji.
//   UJI_DATABASE_URL=... npx tsx ops/verify/verify-account-integration.mts
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { DbClient } from '../../db/pg';

const req = createRequire(`${process.env.UJI_DATABASE_URL}/package.json`);
const { DbMemoryServer } = req('PostgreSQL uji');

const PORT = 5077;
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0;
let fail = 0;
const t = (name: string, ok: boolean, info: unknown = '') => {
	console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name} ${ok ? '' : JSON.stringify(info)}`);
	ok ? pass++ : fail++;
};

const PostgreSQL = await DbMemoryServer.create();
const outbox = path.join(os.tmpdir(), `outbox-${Date.now()}.jsonl`);
fs.writeFileSync(outbox, '');
const env = {
	...process.env,
	NODE_ENV: 'development',
	DATABASE_URL: PostgreSQL.getUri(),
	DATABASE_URL2: '',
	DATABASE_BACKUP_URL: '',
	DATABASE_NAME: 'integ_test',
	DB_SYNC_ENABLED: '',
	STORE_EMAIL_OUTBOX: outbox,
	GOOGLE_LOGIN_TEST_MODE: '1',
	HMPS_TEST_PORT: String(PORT),
};
const run = (args: string[]) => spawn('npx', ['tsx', ...args], { env, shell: true });
await new Promise((resolve) => {
	const seed = run(['db/seed-data.ts']);
	seed.stdout.resume();
	seed.stderr.resume();
	seed.on('exit', resolve);
});
const server: ChildProcess = run(['server/index.ts']);
let log = '';
server.stdout!.on('data', (d) => (log += d));
server.stderr!.on('data', (d) => (log += d));
for (let i = 0; i < 180; i++) {
	if (await fetch(`${BASE}/api/auth/login-targets`).then((r) => r.ok, () => false)) break;
	await new Promise((r) => setTimeout(r, 1000));
}

const cli = await DbClient.connect(PostgreSQL.getUri());
const db = cli.db('integ_test');
const password = `Uji-${crypto.randomBytes(9).toString('hex')}`;
const hash = await bcrypt.hash(password, 10);
const staff: any = await db.collection('users').findOne({ username: 'owner' });
await db.collection('users').updateOne({ _id: staff._id }, { $set: { password: hash, email: 'pengurus@uji.test' } });
const base = { passwordHash: hash, emailVerified: true, status: 'active', tokenVersion: 0, name: 'Uji', createdAt: new Date() };
await db.collection('customers').insertOne({ ...base, email: 'beli@uji.test' });
await db.collection('karyastudents').insertOne({ ...base, email: 'mhs@uji.test', username: 'mhsuji' });

/** Satu "perangkat": kumpulan cookie sendiri. */
function device() {
	const jar = new Map<string, string>();
	const call = async (url: string, body?: unknown) => {
		const r = await fetch(BASE + url, {
			method: body === undefined ? 'GET' : 'POST',
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0',
				Origin: BASE,
				'Content-Type': 'application/json',
				Cookie: Array.from(jar, ([k, v]) => `${k}=${v}`).join('; '),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
		for (const c of r.headers.getSetCookie()) {
			const [k, ...v] = c.split(';')[0].split('=');
			v.join('=') ? jar.set(k, v.join('=')) : jar.delete(k);
		}
		const json: any = await r.json().catch(() => ({}));
		return { status: r.status, json };
	};
	const active = async () => ((await call('/api/account/integration')).json?.data?.sessions || []).map((s: any) => s.type).sort().join(',');
	const key = async (type: string) =>
		(await call('/api/account/integration')).json?.data?.groups?.[0]?.members.find((m: any) => m.type === type)?.key as string;
	return { jar, call, active, key };
}
const staffLogin = (d: ReturnType<typeof device>) => d.call('/api/auth/login', { username: 'owner', password });

// Pembatas login per menit tetap aktif seperti produksi; beri jeda antar kelompok uji
const cooldown = () => new Promise((r) => setTimeout(r, 61_000));

try {
	const a = device();
	let r = await staffLogin(a);
	t('login pengurus', r.status === 200, r);
	r = await a.call('/api/buyer/from-staff', {});
	t('belum terintegrasi: diminta verifikasi dulu', r.status === 409 && r.json?.error?.code === 'LINK_REQUIRED', r);
	r = await a.call('/api/account/link', { as: 'staff', type: 'buyer', email: 'beli@uji.test', password });
	t('integrasi pembeli', r.status === 200, r);
	r = await a.call('/api/account/link', { as: 'staff', type: 'student', email: 'mhs@uji.test', password });
	t('integrasi mahasiswa', r.status === 200, r);
	const staffKey = await a.key('staff');
	const buyerKey = await a.key('buyer');
	const studentKey = await a.key('student');

	r = await a.call('/api/buyer/from-staff', {});
	t('"Akun & pesanan saya" langsung masuk tanpa OTP (email beda)', r.status === 200, r);
	t('sesi pengurus diganti sesi pembeli', (await a.active()) === 'buyer', await a.active());
	r = await a.call('/api/account/switch', { key: studentKey });
	t('pembeli ke mahasiswa tanpa password', r.status === 200, r);
	r = await a.call('/api/account/switch', { key: staffKey });
	t('kembali ke pengurus tanpa password di perangkat yang sama', r.status === 200, r);
	r = await a.call('/api/account/switch', { key: buyerKey });
	t('pengurus ke pembeli lagi', r.status === 200, r);

	r = await a.call('/api/buyer/logout', {});
	t('logout pembeli', r.status === 200, r);
	t('semua akun terintegrasi ikut keluar', (await a.active()) === '', await a.active());
	t('cookie perangkat tepercaya dihapus', !a.jar.has('hmps_staff_trust'), Array.from(a.jar.keys()));

	// Setelah logout, akun pembeli saja tidak boleh membuka admin tanpa bukti
	r = await a.call('/api/buyer/login', { email: 'beli@uji.test', password: 'salah-salah-1' });
	t('password pembeli salah ditolak', r.status === 401, r);
	r = await a.call('/api/buyer/login', { email: 'beli@uji.test', password });
	t('login pembeli', r.status === 200, r);
	r = await a.call('/api/account/switch', { key: staffKey });
	t('ke pengurus sekarang butuh bukti', r.status === 403 && r.json?.error?.code === 'STEP_UP_REQUIRED', r);
	r = await a.call('/api/account/switch', { key: staffKey, password });
	t('dengan password pengurus: berhasil', r.status === 200, r);

	await cooldown();
	for (const [name, url] of [['pengurus', '/api/auth/logout'], ['mahasiswa', '/api/karya/auth/logout']]) {
		const d = device();
		await staffLogin(d);
		await d.call('/api/account/switch', { key: studentKey });
		t(`${name}: dua sesi aktif`, (await d.active()) === 'staff,student', await d.active());
		await d.call(url, {});
		t(`logout ${name} mengeluarkan keduanya`, (await d.active()) === '', await d.active());
	}

	await cooldown();
	// Perangkat lain tanpa jejak pengurus: cookie tepercaya orang lain tidak berlaku setelah password diganti
	const b = device();
	await staffLogin(b);
	await b.call('/api/account/switch', { key: buyerKey });
	await db.collection('users').updateOne({ _id: staff._id }, { $set: { password: await bcrypt.hash(`${password}x`, 10) } });
	r = await b.call('/api/account/switch', { key: staffKey });
	t('password pengurus berubah: kepercayaan perangkat gugur', r.status === 403, r);

	await cooldown();
	// Akun yang tidak terintegrasi tidak ikut keluar
	await db.collection('account_links').deleteMany({});
	const c = device();
	r = await c.call('/api/buyer/login', { email: 'beli@uji.test', password });
	t('login pembeli (perangkat lain)', r.status === 200, r);
	r = await c.call('/api/karya/auth/login', { email: 'mhs@uji.test', password });
	t('login mahasiswa (perangkat lain)', r.status === 200, r);
	await c.call('/api/karya/auth/logout', {});
	t('tidak terintegrasi: logout mahasiswa tidak mengeluarkan pembeli', (await c.active()) === 'buyer', await c.active());
	r = await c.call('/api/auth/switch-to-staff', {});
	t('pesan penolakan tidak membocorkan status tautan', r.status === 403 && !/taut|pengurus/i.test(r.json?.message || ''), r);
	await cooldown();
	// Pembeli biasa tanpa akses admin
	const d = device();
	await d.call('/api/buyer/login', { email: 'beli@uji.test', password });
	r = await d.call('/api/auth/me');
	t('pembeli biasa tidak punya sesi admin', r.status === 401, r.status);
	r = await d.call('/api/account/switch', { key: `staff:main:${staff._id}`, password });
	t('pembeli yang tidak terintegrasi tidak bisa naik ke admin walau tahu kuncinya', r.status === 404, r);
	r = await d.call('/api/karya/auth/access');
	t('pembeli email biasa di Ruang Mahasiswa: diberi penjelasan', r.json?.data?.state === 'not_uin', r.json?.data);
	r = await d.call('/api/account/link', { as: 'buyer', type: 'student', email: 'mhs@uji.test', password });
	t('pembeli menyambung akun mahasiswa sendiri', r.status === 200, r);
	r = await d.call('/api/karya/auth/access');
	t('Ruang Mahasiswa menawarkan akun terintegrasi (dibuka otomatis)', !!r.json?.data?.linked?.key, r.json?.data);
	r = await d.call('/api/account/switch', { key: r.json?.data?.linked?.key });
	t('pindah ke mahasiswa tanpa password', r.status === 200 && (await d.active()) === 'buyer,student', await d.active());
} catch (e) {
	t('uji berjalan sampai selesai', false, String(e));
	console.log(log.slice(-3000));
}

console.log(`total=${pass + fail} pass=${pass} fail=${fail}`);
await cli.close();
if (process.platform === 'win32') spawn('taskkill', ['/pid', String(server.pid), '/T', '/F']);
else server.kill();
await PostgreSQL.stop();
setTimeout(() => process.exit(fail ? 1 : 0), 1000);
