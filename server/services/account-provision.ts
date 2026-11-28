/**
 * Akun otomatis untuk email kampus mahasiswa TI: satu kali membuktikan email, tersedia akun Encoder Store
 * (pembeli) dan akun Karya TI (mahasiswa).
 *
 * Aturan keamanan:
 *  - sumbernya harus akun aktif dengan email TERVERIFIKASI (bukti memegang email kampus);
 *  - akun tujuan yang sudah ada dan sudah terverifikasi TIDAK pernah ditimpa dan tidak diberi sesi;
 *  - akun tujuan yang belum pernah membuktikan email (password bisa dipasang pihak lain) diambil alih pemilik email;
 *  - tidak pernah membuat atau menyentuh akun pengurus;
 *  - akun yang dihapus sendiri tidak dibuat ulang otomatis (opt-out).
 */
import type { Request, Response } from 'express';
import { KARYA_STUDENT_EMAIL_DOMAIN } from '../../shared/karya';
import { Customer, CustomerSession } from '../../db/mongodb';
import { getKaryaSettings, KaryaStudent, KaryaStudentSession } from '../models/karya';
import { claimOrdersForCustomer, startBuyerSession } from './buyer-auth';
import { checkStudentEmail, normalizeStudentEmail, startStudentSession, uniqueUsername } from './karya-auth';
import { staffExistsForEmail } from './unified-login';

export type KaryaAccessState =
	| 'ready' // bisa dibuatkan sekarang
	| 'exists' // sudah punya akun Karya; perlu masuk ke akun itu
	| 'not_uin' // email bukan email mahasiswa UIN
	| 'not_ti' // email UIN, tetapi bukan NIM Teknik Informatika
	| 'blocked'
	| 'closed' // pendaftaran ditutup
	| 'opted_out' // akun Karya pernah dihapus pemiliknya
	| 'unverified'
	| 'disabled';

/** Keadaan akses Karya TI untuk seorang pembeli. Hanya membaca. */
export async function karyaAccessForBuyer(buyer: any): Promise<{ state: KaryaAccessState; student?: any }> {
	if (!buyer || buyer.status !== 'active' || !buyer.emailVerified) return { state: 'unverified' };
	const email = normalizeStudentEmail(buyer.email);
	if (!email.endsWith(`@${KARYA_STUDENT_EMAIL_DOMAIN}`)) return { state: 'not_uin' };
	if (!checkStudentEmail(email).ok) return { state: 'not_ti' };
	const settings = await getKaryaSettings();
	if (!settings.enabled) return { state: 'disabled' };
	const student: any = await KaryaStudent.findOne({ email }).lean();
	if (student) {
		const suspended = student.suspendedUntil && new Date(student.suspendedUntil).getTime() > Date.now();
		if (student.status === 'blocked' || student.status === 'deleted' || suspended) return { state: 'blocked' };
		if (student.emailVerified) return { state: 'exists' };
		return { state: 'ready', student };
	}
	if (!settings.registrationOpen) return { state: 'closed' };
	if (buyer.karyaOptOut) return { state: 'opted_out' };
	return { state: 'ready' };
}

/** Buat (atau ambil alih yang belum terverifikasi) akun Karya dari akun pembeli. Tanpa sesi. */
export async function provisionStudent(buyer: any): Promise<{ state: KaryaAccessState; student?: any }> {
	const access = await karyaAccessForBuyer(buyer);
	if (access.state !== 'ready') return { state: access.state };
	const email = normalizeStudentEmail(buyer.email);
	const elig = checkStudentEmail(email);
	if (!elig.ok) return { state: 'not_ti' };
	const googleSub = buyer.googleSub && !(await KaryaStudent.exists({ googleSub: buyer.googleSub, email: { $ne: email } })) ? buyer.googleSub : undefined;
	const proven = { emailVerified: true, status: 'active' as const, passwordHash: buyer.passwordHash || '', nim: elig.nim, verifiedTi: true, ...(googleSub ? { googleSub } : {}) };

	if (access.student) {
		await KaryaStudent.updateOne({ _id: access.student._id }, { $set: proven, $inc: { tokenVersion: 1 } });
		await KaryaStudentSession.updateMany({ studentId: access.student._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
		return { state: 'ready', student: await KaryaStudent.findById(access.student._id).lean() };
	}
	const name = String(buyer.name || '').trim() || 'Mahasiswa TI';
	try {
		// Dibuat otomatis → privat dulu; pemilik sendiri yang memutuskan tampil di direktori publik
		return { state: 'ready', student: (await KaryaStudent.create({ email, name, username: await uniqueUsername(name), profilePublic: false, ...proven })).toObject() };
	} catch (e: any) {
		// Dua permintaan bersamaan: akun sudah dibuat permintaan lain
		if (e?.code === 11000) return { state: 'exists' };
		throw e;
	}
}

/**
 * Aktifkan Karya dari sesi pembeli lalu masuk sebagai mahasiswa.
 * `explicit` = pengguna menekan tombol sendiri, sehingga opt-out boleh dibatalkan.
 */
export async function activateStudentFromBuyer(req: Request, res: Response, buyer: any, explicit = false): Promise<{ state: KaryaAccessState; created: boolean }> {
	let source = buyer;
	if (explicit && buyer?.karyaOptOut) {
		await Customer.updateOne({ _id: buyer._id }, { $unset: { karyaOptOut: 1 } });
		source = { ...buyer, karyaOptOut: false };
	}
	const r = await provisionStudent(source);
	if (!r.student) return { state: r.state, created: false };
	await startStudentSession(req, res, r.student);
	return { state: 'ready', created: true };
}

/** Buat (atau ambil alih yang belum diverifikasi) akun Encoder Store dari akun mahasiswa TI terverifikasi. Tanpa sesi. */
export async function provisionBuyer(student: any): Promise<any | null> {
	if (!student?.emailVerified || student.status !== 'active' || student.buyerOptOut) return null;
	const email = normalizeStudentEmail(student.email);
	if (!checkStudentEmail(email).ok) return null;
	const existing: any = await Customer.findOne({ email }).lean();
	if (existing && existing.status !== 'pending') return null;
	if (await staffExistsForEmail(email)) return null; // akun pembeli pengurus hanya lahir dari sesi pengurus
	const googleSub = student.googleSub && !(await Customer.exists({ googleSub: student.googleSub, email: { $ne: email } })) ? student.googleSub : undefined;
	const proven = { emailVerified: true, status: 'active' as const, passwordHash: student.passwordHash || '', ...(googleSub ? { googleSub } : {}) };
	if (existing) {
		await Customer.updateOne({ _id: existing._id }, { $set: proven, $inc: { tokenVersion: 1 } });
		await CustomerSession.updateMany({ customerId: existing._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
		return Customer.findById(existing._id).lean();
	}
	try {
		return (await Customer.create({ email, name: student.name || 'Mahasiswa TI', ...proven })).toObject();
	} catch (e: any) {
		if (e?.code === 11000) return null;
		throw e;
	}
}

/**
 * Setelah mahasiswa TI masuk dengan email terverifikasi: siapkan akun Encoder Store bila belum ada.
 * Sesi pembeli hanya dibuka untuk akun yang baru dibuat/diambil alih, dan tidak bila sedang masuk sebagai pengurus.
 */
export async function createBuyerFromStudent(req: Request, res: Response, student: any): Promise<boolean> {
	const buyer = await provisionBuyer(student);
	if (!buyer) return false;
	if (!req.cookies?.authToken) {
		await startBuyerSession(req, res, buyer);
		await claimOrdersForCustomer(req, buyer);
	}
	return true;
}

const SYNC_MIGRATION = 'uin-ti-account-sync-v1';
const PRIVATE_MIGRATION = 'uin-ti-account-private-v1';

/**
 * Sekali jalan: akun Karya hasil sinkron 4.78.0 yang belum pernah dipakai pemiliknya (tidak pernah masuk, belum memilih
 * username, bukan buatan admin) dijadikan privat.
 */
export async function hideUnusedAutoStudents(): Promise<number | null> {
	const { Settings } = await import('../../db/mongodb');
	const settings: any = await Settings.findOne().select('appliedMigrations').lean();
	if (!settings || (settings.appliedMigrations || []).includes(PRIVATE_MIGRATION)) return null;
	const r = await KaryaStudent.updateMany(
		{ lastLoginAt: null, usernameSet: { $ne: true }, createdByAdmin: { $ne: true }, profilePublic: { $ne: false } },
		{ $set: { profilePublic: false } },
	);
	await Settings.updateOne({ _id: settings._id }, { $addToSet: { appliedMigrations: PRIVATE_MIGRATION } });
	console.log(`[account-provision] ${r.modifiedCount || 0} akun Karya otomatis dijadikan privat`);
	return r.modifiedCount || 0;
}

/**
 * Sekali jalan: akun yang SUDAH ada dengan email kampus TI terverifikasi dilengkapi pasangannya
 * (pembeli → Karya, mahasiswa → Store). Tidak membuat sesi dan tidak menimpa akun yang sudah terverifikasi.
 */
export async function syncExistingUinAccounts(): Promise<{ students: number; buyers: number } | null> {
	const { Settings } = await import('../../db/mongodb');
	const settings: any = await Settings.findOne().select('appliedMigrations').lean();
	if (!settings || (settings.appliedMigrations || []).includes(SYNC_MIGRATION)) return null;
	const uin = new RegExp(`@${KARYA_STUDENT_EMAIL_DOMAIN.replace(/\./g, '\\.')}$`, 'i');
	let students = 0;
	let buyers = 0;
	let failed = 0;
	for (const buyer of await Customer.find({ email: uin, status: 'active', emailVerified: true }).lean()) {
		const r = await quietly('sinkron pembeli → karya', () => provisionStudent(buyer));
		if (!r) failed++;
		else if (r.student) students++;
	}
	for (const student of await KaryaStudent.find({ email: uin, status: 'active', emailVerified: true }).lean()) {
		const r = await quietly('sinkron karya → pembeli', async () => ({ buyer: await provisionBuyer(student) }));
		if (!r) failed++;
		else if (r.buyer) buyers++;
	}
	// Ada yang gagal → jangan ditandai, dicoba lagi saat server menyala berikutnya
	if (!failed) await Settings.updateOne({ _id: settings._id }, { $addToSet: { appliedMigrations: SYNC_MIGRATION } });
	console.log(`[account-provision] sinkron akun lama: ${students} akun Karya, ${buyers} akun Store dibuat${failed ? `, ${failed} gagal` : ''}`);
	return { students, buyers };
}

/** Versi aman untuk dipanggil dari alur login: kegagalan pembuatan akun tambahan tidak menggagalkan login. */
export async function quietly<T>(label: string, task: () => Promise<T>): Promise<T | null> {
	try {
		return await task();
	} catch (e) {
		console.warn(`[account-provision] ${label}:`, (e as Error)?.message);
		return null;
	}
}
