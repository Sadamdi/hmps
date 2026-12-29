/**
 * Koneksi terpisah ke database cadangan (DATABASE_BACKUP_URL).
 * Tidak dipakai untuk lalu lintas aplikasi, hanya untuk snapshot, daftar, dan pemulihan.
 */
import { Client } from './pg';

let backupClient: Client | null = null;

/** Hubungkan bila env diset. Dipanggil sekali setelah connectDB() sukses. */
export async function connectBackupIfConfigured(): Promise<boolean> {
	const url = process.env.DATABASE_BACKUP_URL?.trim();
	if (!url) return false;
	if (backupClient) return true;
	const client = new Client(url, { max: 2 });
	try {
		await client.connect();
		backupClient = client;
		console.log('[DB cadangan] Terhubung');
		return true;
	} catch (err: any) {
		console.error('[DB cadangan] Gagal terhubung:', err?.message || err);
		await client.close().catch(() => {});
		return false;
	}
}

export function getBackupClient(): Client | null {
	return backupClient;
}

export async function disconnectBackup(): Promise<void> {
	await backupClient?.close().catch(() => {});
	backupClient = null;
}
