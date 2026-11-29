/** Penjadwalan cermin database lokal -> cloud: kunci jalan tunggal, coba ulang, peringatan email. */
import mongoose from 'mongoose';
import { HEAVY_COLLECTIONS, mirrorDbName, syncDatabases, type SyncTarget } from './db-sync';
import { sendOpsAlertEmail } from './email';

const RETRY_MS = 15 * 60 * 1000;
const MAX_RETRY = 3;
const ALERT_AFTER = 3;

let running = false;
let retries = 0;
let failStreak = 0;
let retryTimer: NodeJS.Timeout | null = null;

export function getSyncTargets(): SyncTarget[] {
	const targets: SyncTarget[] = [];
	const main = process.env.DB_SYNC_MAIN_URI?.trim();
	const backup = process.env.MONGODB_URI_BACKUP?.trim();
	if (main && main !== process.env.MONGODB_URI) {
		targets.push({ name: 'utama', uri: main, dbName: (db) => db });
	}
	if (backup && backup !== process.env.MONGODB_URI) {
		targets.push({ name: 'cadangan', uri: backup, dbName: mirrorDbName });
	}
	return targets;
}

/** Jadwal tiap jam: data inti selalu; statistik/log tiap 6 jam; pencocokan jumlah sekali sehari. */
export function syncOptionsForHour(hour: number) {
	return {
		exclude: hour % 6 === 0 ? [] : HEAVY_COLLECTIONS,
		verify: hour === 0,
	};
}

export async function runDbSyncJob(opts: { full?: boolean } = {}): Promise<void> {
	if (process.env.DB_SYNC_ENABLED !== '1' || running) return;
	if (mongoose.connection.readyState !== 1) return;
	const targets = getSyncTargets();
	if (targets.length === 0) return;
	running = true;
	if (retryTimer) {
		clearTimeout(retryTimer);
		retryTimer = null;
	}
	const startedAt = Date.now();
	try {
		const { Community } = await import('../../db/mongodb');
		const communities = (await Community.find({ status: 'active' }, 'dbName').lean()) as any[];
		const dbNames = [
			mongoose.connection.name,
			...communities.map((c) => String(c.dbName || '')).filter(Boolean),
		];
		const results = await syncDatabases({
			source: mongoose.connection.getClient() as any,
			dbNames,
			targets,
			options: opts.full ? { verify: true } : syncOptionsForHour(new Date().getHours()),
		});
		for (const r of results) {
			console.log(
				`[DbSync] ${r.target}: ${r.ok ? 'berhasil' : 'GAGAL'} (disalin ${r.copied}, dilewati ${r.skipped})${r.error ? ` — ${r.error}` : ''}`,
			);
		}
		console.log(`[DbSync] selesai dalam ${Math.round((Date.now() - startedAt) / 1000)} dtk`);
		const failed = results.filter((r) => !r.ok);
		if (failed.length === 0) {
			retries = 0;
			failStreak = 0;
		} else {
			await handleFailure(failed.map((r) => `${r.target}: ${r.error}`).join('\n'));
		}
	} catch (error) {
		await handleFailure((error as Error).message);
	} finally {
		running = false;
	}
}

async function handleFailure(detail: string): Promise<void> {
	failStreak++;
	console.error('[DbSync] gagal:', detail);
	if (retries < MAX_RETRY) {
		retries++;
		retryTimer = setTimeout(() => void runDbSyncJob(), RETRY_MS);
		retryTimer.unref();
	} else {
		retries = 0;
	}
	const to = process.env.DB_SYNC_ALERT_EMAIL || process.env.EMAIL;
	if (failStreak === ALERT_AFTER && to) {
		await sendOpsAlertEmail({
			to,
			subject: '[HMPS] Sinkron database ke cloud gagal berulang',
			text: `Sinkron gagal ${failStreak} kali berturut-turut.\n\n${detail}\n\nData utama (lokal) tidak berubah; salinan di cloud tidak lagi terbaru.`,
		}).catch((e) => console.error('[DbSync] email peringatan gagal:', (e as Error).message));
	}
}
