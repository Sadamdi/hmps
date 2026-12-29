// Denyut sekarang ke semua database: buka koneksi, tulis satu baris, baca, hapus.
//   npx tsx ops/local-db/heartbeat.mts
import 'dotenv/config';
import { beat, getHeartbeatTargets } from '../../server/services/db-heartbeat';

const targets = getHeartbeatTargets();
if (targets.length === 0) {
	console.error('DATABASE_URL belum diisi');
	process.exit(1);
}
const results = await Promise.all(targets.map(beat));
for (const r of results) console.log(`${r.ok ? 'AKTIF' : 'GAGAL'} ${r.name} ${r.ms} ms${r.error ? ` (${r.error})` : ''}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
