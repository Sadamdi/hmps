// Jalankan cermin database sekarang (tanpa menunggu jadwal 3 jam).
//   cd /var/www/hmps && npx tsx ops/local-db/sync-now.mts
import 'dotenv/config';
import odm from '../../db/pg';
import { connectDB } from '../../db/models';
import { runDbSyncJob } from '../../server/services/db-sync-job';

await connectDB();
await runDbSyncJob();
await odm.disconnect();
process.exit(0);
