/**
 * Koneksi PostgreSQL terpisah ke cluster backup (DATABASE_BACKUP_URL).
 * Tidak dipakai untuk traffic aplikasi — hanya untuk job snapshot / list / restore.
 * Main tetap lewat odm di db/models.ts.
 */
import { DbClient } from './pg';

let backupClient: DbClient | null = null;

/**
 * Hubungkan ke cluster backup jika env diset. Dipanggil sekali setelah connectDB() sukses.
 */
export async function connectBackupIfConfigured(): Promise<boolean> {
	const uri = process.env.DATABASE_BACKUP_URL?.trim();
	if (!uri) {
		return false;
	}
	if (backupClient) {
		return true;
	}
	try {
		const client = new DbClient(uri);
		await client.connect();
		await client.db('admin').command({ ping: 1 });
		backupClient = client;
		console.log('[PostgreSQL backup] Terhubung ke cluster backup (ping OK)');
		return true;
	} catch (err: any) {
		console.error(
			'[PostgreSQL backup] Gagal konek ke cluster backup:',
			err?.message || err,
		);
		backupClient = null;
		return false;
	}
}

export function getBackupClient(): DbClient | null {
	return backupClient;
}

export async function disconnectBackupDb(): Promise<void> {
	if (backupClient) {
		try {
			await backupClient.close();
		} catch {
			// ignore
		}
		backupClient = null;
	}
}
