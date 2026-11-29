/**
 * Integrasi akun: pengurus, pembeli, dan mahasiswa milik satu orang disambungkan (tidak dilebur) dan bisa dicopot.
 *
 * Aturan keamanan:
 *  - menyambung butuh sesi aktif di satu akun DAN kredensial akun lainnya (password/Google); sesi atau email sama saja tidak cukup;
 *  - akun pengurus hanya masuk grup dari sesi pengurus itu sendiri; akun pembeli/mahasiswa tidak bisa mengklaimnya,
 *    juga tidak bisa menambah anggota ke grup yang berisi pengurus;
 *  - satu akun hanya berada di satu grup, tanpa penggabungan grup otomatis;
 *  - anggota yang emailnya berubah, dihapus, diblokir, atau belum terverifikasi dikeluarkan saat grup dibaca;
 *  - kembali ke pengurus tanpa password hanya di perangkat yang pengurusnya sudah terbukti, sampai logout;
 *  - logout salah satu akun mengeluarkan semua akun segrup di perangkat itu;
 *  - password hanya mengalir dari pengurus ke pembeli/mahasiswa beremail sama, tidak pernah sebaliknya.
 */
import type { Request, Response } from 'express';
import { Customer, CustomerSession } from '../../db/mongodb';
import { authenticate, clearStaffTrust, endStaffSession, hasStaffTrust, setStaffTrust, verifyPassword } from '../auth';
import { AccountLink, type LinkMember, type LinkType } from '../models/account-link';
import { KaryaStudent, KaryaStudentSession } from '../models/karya';
import { logSecurityEvent } from '../models/security-event';
import { getRealClientIp } from '../lib/geoip';
import { accountLockRemaining, recordAccountLoginFailure, resetAccountLoginFailures } from '../middleware/account-login-throttle';
import { endBuyerSession, getBuyer } from './buyer-auth';
import { sendAccountLinkEmail } from './email';
import { endStudentSession, getStudent } from './karya-auth';
import { staffScopeFromReq, storageForScope } from './unified-login';

export const MAX_MEMBERS = 8;

export class LinkError extends Error {
	constructor(public status: number, public code: string, message: string, public retryAfter?: number) {
		super(message);
	}
}

export interface Account {
	type: LinkType;
	scope: string;
	id: string;
	key: string;
	email: string;
	name: string;
	passwordHash: string;
	googleSub?: string;
	raw: any;
}

export const keyOf = (type: LinkType, scope: string, id: unknown) => `${type}:${type === 'staff' ? scope || 'main' : ''}:${String(id)}`;
const lower = (v: unknown) => String(v || '').trim().toLowerCase();

function toAccount(type: LinkType, scope: string, raw: any): Account {
	return {
		type,
		scope: type === 'staff' ? scope || 'main' : '',
		id: String(raw._id),
		key: keyOf(type, scope, raw._id),
		email: lower(raw.email),
		name: String(raw.name || raw.username || ''),
		passwordHash: String((type === 'staff' ? raw.password : raw.passwordHash) || ''),
		googleSub: raw.googleSub,
		raw,
	};
}

const buyerUsable = (c: any) => !!c && c.status === 'active' && c.emailVerified;
const studentUsable = (s: any) => !!s && s.status === 'active' && s.emailVerified && !(s.suspendedUntil && new Date(s.suspendedUntil).getTime() > Date.now());

/** Akun yang masih layak menjadi anggota, atau null. Galat database dilempar (jangan dianggap "akun hilang"). */
export async function loadAccount(type: LinkType, scope: string, id: string): Promise<Account | null> {
	if (!/^[a-f0-9]{24}$/i.test(id)) return null;
	if (type === 'buyer') {
		const c: any = await Customer.findById(id).lean();
		return buyerUsable(c) ? toAccount(type, '', c) : null;
	}
	if (type === 'student') {
		const s: any = await KaryaStudent.findById(id).lean();
		return studentUsable(s) ? toAccount(type, '', s) : null;
	}
	const ctx = await storageForScope(scope || 'main');
	const u: any = ctx ? await ctx.storage.getUserById(id) : null;
	return u && u.email ? toAccount('staff', scope, u) : null;
}

/** Sesi pengurus yang sah penuh (termasuk cek perangkat & diam), tanpa mengirim respons. */
export async function strictStaff(req: Request): Promise<Account | null> {
	if (!req.cookies?.authToken) return null;
	const ok = await new Promise<boolean>((resolve) => {
		const silent: any = { status: () => silent, json: () => (resolve(false), silent) };
		void authenticate(req, silent as Response, () => resolve(true));
	});
	const user: any = (req as any).user;
	if (!ok || !user?._id || !user.email) return null;
	(req as any)._staffTenantDb = (req as any)._authTokenTenant || (req.isTenantRequest ? req.tenantDbName : undefined);
	return toAccount('staff', await staffScopeFromReq(req), user);
}

/** Semua akun yang sedang masuk pada permintaan ini. */
export async function sessionAccounts(req: Request): Promise<Account[]> {
	const [staff, buyer, student] = await Promise.all([strictStaff(req), getBuyer(req), getStudent(req)]);
	const out: Account[] = [];
	if (staff) out.push(staff);
	if (buyerUsable(buyer)) out.push(toAccount('buyer', '', buyer));
	if (studentUsable(student)) out.push(toAccount('student', '', student));
	return out;
}

/** Grup yang memuat `key`, setelah anggota yang tidak sah lagi dikeluarkan. */
export async function groupOf(key: string): Promise<{ id: string; members: { link: LinkMember; account: Account }[] } | null> {
	const g: any = await AccountLink.findOne({ 'members.key': key }).lean();
	if (!g) return null;
	const checked = await Promise.all(
		(g.members as LinkMember[]).map(async (link) => {
			const account = await loadAccount(link.type, link.scope, link.accountId);
			return { link, account: account && account.email === link.email ? account : null };
		}),
	);
	const valid = checked.filter((m): m is { link: LinkMember; account: Account } => !!m.account);
	if (valid.length < 2) {
		await AccountLink.deleteOne({ _id: g._id });
		return null;
	}
	if (valid.length !== checked.length) {
		await AccountLink.updateOne({ _id: g._id }, { $pull: { members: { key: { $in: checked.filter((m) => !m.account).map((m) => m.link.key) } } } });
	}
	return valid.some((m) => m.link.key === key) ? { id: String(g._id), members: valid } : null;
}

export type Proof = { email?: string; password?: string; idToken?: string };

function checkLock(key: string) {
	const wait = accountLockRemaining(key);
	if (wait > 0) throw new LinkError(429, 'ACCOUNT_LOGIN_THROTTLED', 'Terlalu banyak percobaan. Coba lagi nanti.', wait);
}

async function googleIdentity(idToken: string) {
	const { verifyGoogleIdToken, GoogleLoginError } = await import('./google-login');
	try {
		return await verifyGoogleIdToken(idToken);
	} catch (e) {
		if (e instanceof GoogleLoginError) throw new LinkError(401, e.code, e.message);
		throw e;
	}
}

/** Buktikan kepemilikan akun pembeli/mahasiswa dengan password atau Google. */
export async function proveAccount(type: 'buyer' | 'student', proof: Proof): Promise<{ account: Account; password?: string }> {
	const Model: any = type === 'buyer' ? Customer : KaryaStudent;
	const invalid = () => new LinkError(401, 'INVALID_CREDENTIALS', 'Email/password atau akun Google tidak cocok dengan akun yang aktif dan terverifikasi.');
	if (proof.idToken) {
		const g = await googleIdentity(proof.idToken);
		const raw: any = (await Model.findOne({ googleSub: g.uid }).lean()) || (await Model.findOne({ email: lower(g.email) }).lean());
		const account = raw && (await loadAccount(type, '', String(raw._id)));
		if (!account) throw invalid();
		return { account };
	}
	const email = lower(proof.email);
	if (!email || !proof.password) throw new LinkError(400, 'PROOF_REQUIRED', 'Masukkan email dan password akun yang akan disambungkan, atau pakai Google.');
	// Kunci yang sama dengan halaman login, agar menyambung bukan jalan memutar untuk menebak password
	const lock = `${type}-all:${email}`;
	checkLock(lock);
	const raw: any = await Model.findOne({ email }).lean();
	if (!raw?.passwordHash || !(await verifyPassword(proof.password, raw.passwordHash))) {
		recordAccountLoginFailure(lock);
		throw invalid();
	}
	resetAccountLoginFailures(lock);
	const account = await loadAccount(type, '', String(raw._id));
	if (!account) throw invalid();
	return { account, password: proof.password };
}

const member = (a: Account, by: string): LinkMember => ({ key: a.key, type: a.type, scope: a.scope, accountId: a.id, email: a.email, linkedAt: new Date(), linkedBy: by });

function announce(req: Request, event: 'linked' | 'unlinked', changed: Account[], everyone: Account[], by: Account) {
	const label = (a: Account) => `${a.type === 'staff' ? `Pengurus${a.scope !== 'main' ? ` (${a.scope})` : ''}` : a.type === 'buyer' ? 'Pembeli' : 'Mahasiswa TI'} · ${a.email}`;
	void logSecurityEvent({ type: 'account_link', ip: getRealClientIp(req), path: req.path, userAgent: String(req.headers['user-agent'] || ''), details: { event, by: by.key, accounts: changed.map((a) => a.key) } });
	for (const to of Array.from(new Set(everyone.map((a) => a.email).filter(Boolean)))) {
		void sendAccountLinkEmail({ to, event, accounts: changed.map(label), by: label(by) }).catch((e) => console.warn('[account-link] email gagal:', (e as Error)?.message));
	}
}

/** Sambungkan `target` (sudah dibuktikan) ke akun yang sedang masuk (`initiator`). */
export async function linkAccounts(req: Request, initiator: Account, target: Account, password?: string): Promise<void> {
	if (target.type === 'staff') throw new LinkError(403, 'STAFF_LINK_FROM_STAFF', 'Akun pengurus hanya bisa disambungkan dari sesi pengurus itu sendiri.');
	if (initiator.key === target.key) throw new LinkError(400, 'SAME_ACCOUNT', 'Itu akun yang sedang Anda pakai.');
	const [mine, theirs] = await Promise.all([groupOf(initiator.key), groupOf(target.key)]);
	if (theirs) {
		if (mine && mine.id === theirs.id) return;
		throw new LinkError(409, 'ALREADY_LINKED', 'Akun itu sudah terintegrasi dengan akun lain. Copot dulu dari sana.');
	}
	const current = mine ? mine.members.map((m) => m.account) : [initiator];
	if (current.some((a) => a.type === 'staff') && initiator.type !== 'staff') {
		throw new LinkError(403, 'STAFF_GROUP_FROM_STAFF', 'Grup ini berisi akun pengurus. Tambahkan akun dari sesi pengurus.');
	}
	if (current.length >= MAX_MEMBERS) throw new LinkError(409, 'GROUP_FULL', 'Jumlah akun terintegrasi sudah maksimal.');
	try {
		if (mine) {
			const r = await AccountLink.updateOne({ _id: mine.id, 'members.key': { $ne: target.key } }, { $push: { members: member(target, initiator.key) } });
			if (!r.modifiedCount) return;
		} else {
			await AccountLink.create({ members: [member(initiator, initiator.key), member(target, initiator.key)] });
		}
	} catch (e: any) {
		if (e?.code === 11000) throw new LinkError(409, 'ALREADY_LINKED', 'Akun itu baru saja diintegrasikan. Muat ulang halaman.');
		throw e;
	}
	// Password yang dipakai ternyata sama dengan password pengurus beremail sama → satukan hash agar pindah ke admin tanpa verifikasi ulang
	const staff = [...current, target].find((a) => a.type === 'staff' && a.email === target.email);
	if (staff && password && staff.passwordHash && (await verifyPassword(password, staff.passwordHash))) await setPasswordHash(target, staff.passwordHash, false);
	announce(req, 'linked', [target], [...current, target], initiator);
}

/** Copot satu akun dari grup. `callers` = akun yang sedang masuk pada permintaan ini. */
export async function unlinkAccount(req: Request, callers: Account[], targetKey: string): Promise<void> {
	const group = await groupOf(targetKey);
	const target = group?.members.find((m) => m.link.key === targetKey)?.account;
	const mine = group ? callers.filter((c) => group.members.some((m) => m.link.key === c.key)) : [];
	if (!group || !target || !mine.length) throw new LinkError(404, 'NOT_LINKED', 'Akun itu tidak terintegrasi dengan akun Anda.');
	const by = mine.find((c) => c.key === targetKey) || mine.find((c) => c.type === 'staff') || mine[0];
	if (target.type === 'staff' && by.key !== targetKey && by.type !== 'staff') {
		throw new LinkError(403, 'STAFF_UNLINK_FROM_STAFF', 'Akun pengurus hanya bisa dicopot dari sesi pengurus.');
	}
	const everyone = group.members.map((m) => m.account);
	if (everyone.length <= 2) await AccountLink.deleteOne({ _id: group.id });
	else await AccountLink.updateOne({ _id: group.id }, { $pull: { members: { key: targetKey } } });
	// Tautan pengurus–pembeli lama di antara anggota yang terpisah ikut dilepas
	for (const buyer of everyone.filter((a) => a.type === 'buyer')) {
		const l = buyer.raw?.linkedStaff;
		if (!l?.userId) continue;
		const staffKey = keyOf('staff', l.scope, l.userId);
		if (buyer.key === targetKey ? everyone.some((a) => a.key === staffKey) : staffKey === targetKey) {
			await Customer.updateOne({ _id: buyer.id }, { $unset: { linkedStaff: 1 } });
		}
	}
	announce(req, 'unlinked', [target], everyone, by);
}

/** Id akun pembeli milik orang yang sama (terintegrasi). Dipakai untuk menampilkan riwayat pesanan gabungan. */
export async function linkedBuyerIds(buyerId: unknown): Promise<any[]> {
	try {
		const group = await groupOf(keyOf('buyer', '', buyerId));
		const ids = group?.members.filter((m) => m.account.type === 'buyer').map((m) => m.account.raw._id);
		return ids?.length ? ids : [buyerId];
	} catch {
		return [buyerId];
	}
}

async function setPasswordHash(account: Account, hash: string, signOut: boolean) {
	const update: any = { $set: { passwordHash: hash } };
	if (signOut) update.$inc = { tokenVersion: 1 };
	if (account.type === 'buyer') {
		await Customer.updateOne({ _id: account.id }, update);
		if (signOut) await CustomerSession.updateMany({ customerId: account.id, revokedAt: null }, { $set: { revokedAt: new Date() } });
	} else if (account.type === 'student') {
		await KaryaStudent.updateOne({ _id: account.id }, update);
		if (signOut) await KaryaStudentSession.updateMany({ studentId: account.id, revokedAt: null }, { $set: { revokedAt: new Date() } });
	}
}

/**
 * Setelah password sebuah akun diganti: samakan akun terintegrasi beremail sama yang berada "di bawahnya".
 *  - sumber pengurus → pembeli & mahasiswa;
 *  - sumber pembeli/mahasiswa → pembeli & mahasiswa lain, kecuali grup berisi pengurus beremail sama (password
 *    mereka mengikuti pengurus). Tidak pernah menulis password pengurus.
 */
export async function propagatePassword(sourceKey: string): Promise<void> {
	try {
		const group = await groupOf(sourceKey);
		const source = group?.members.find((m) => m.link.key === sourceKey)?.account;
		if (!group || !source?.passwordHash) return;
		const peers = group.members.map((m) => m.account).filter((a) => a.key !== sourceKey && a.email === source.email);
		if (source.type !== 'staff' && peers.some((a) => a.type === 'staff')) return;
		for (const peer of peers) {
			if (peer.type === 'staff' || peer.passwordHash === source.passwordHash) continue;
			if (source.type !== 'staff' && peer.type === 'buyer' && peer.raw?.linkedStaff?.userId) continue;
			await setPasswordHash(peer, source.passwordHash, true);
		}
	} catch (e) {
		console.warn('[account-link] samakan password gagal:', (e as Error)?.message);
	}
}

const trustSubject = (staff: Account) => `${staff.key}|${staff.passwordHash}|${staff.raw?.tokenVersion || 0}`;

/** Panggil saat pengurus (sesi sah) berpindah ke akun lain, agar bisa kembali tanpa password. */
export function trustStaffDevice(req: Request, res: Response, staff: Account): void {
	setStaffTrust(req, res, trustSubject(staff));
}

/**
 * Logout dari satu jenis akun. Pengurus dan pembeli selalu keluar bersama; akun lain yang terintegrasi dengan
 * akun yang dikeluarkan ikut keluar, akun yang tidak terintegrasi tetap masuk.
 */
export async function logoutLinked(req: Request, res: Response, from: LinkType): Promise<void> {
	const direct: LinkType[] = from === 'student' ? ['student'] : ['staff', 'buyer'];
	const out = new Set<LinkType>(direct);
	try {
		const sessions = await sessionAccounts(req);
		for (const s of sessions.filter((a) => direct.includes(a.type))) {
			(await groupOf(s.key))?.members.forEach((m) => out.add(m.account.type));
		}
	} catch (e) {
		console.warn('[account-link] logout terintegrasi gagal diperiksa:', (e as Error)?.message);
	}
	if (out.has('staff')) await endStaffSession(req, res);
	if (out.has('buyer')) {
		await getBuyer(req);
		await endBuyerSession(req, res);
	}
	if (out.has('student')) await endStudentSession(req, res);
	clearStaffTrust(res);
}

/**
 * Bukti untuk naik ke akun pengurus dari akun pembeli/mahasiswa. Tanpa bukti baru bila perangkat sudah tepercaya atau
 * sebuah sesi sumber beremail sama memakai password yang persis sama dengan pengurus; selain itu password atau Google.
 */
export async function proveStaffStepUp(req: Request, staff: Account, sources: Account[], proof: Proof): Promise<void> {
	if (hasStaffTrust(req, trustSubject(staff))) return;
	if (sources.some((s) => s.email === staff.email && !!staff.passwordHash && s.passwordHash === staff.passwordHash)) return;
	const lock = String(staff.raw?.username || staff.email);
	if (proof.idToken) {
		checkLock(lock);
		const g = await googleIdentity(proof.idToken);
		if (lower(g.email) !== staff.email) throw new LinkError(401, 'INVALID_CREDENTIALS', 'Akun Google tidak sesuai dengan email pengurus.');
		return;
	}
	if (!proof.password) throw new LinkError(403, 'STEP_UP_REQUIRED', 'Masukkan password akun pengurus atau pakai Google untuk membuka Dashboard Admin.');
	checkLock(lock);
	if (!(await verifyPassword(proof.password, staff.passwordHash))) {
		recordAccountLoginFailure(lock);
		throw new LinkError(401, 'INVALID_CREDENTIALS', 'Password pengurus salah.');
	}
}
