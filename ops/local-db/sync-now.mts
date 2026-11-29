// Jalankan cermin database sekarang. Bawaan: lengkap; --jadwal: seperti putaran per jam.
//   cd /var/www/hmps && npx tsx ops/local-db/sync-now.mts
import 'dotenv/config';
import odm from '../../db/pg';
import { connectDB } from '../../db/models';
import { runDbSyncJob } from '../../server/services/db-sync-job';

await connectDB();
await runDbSyncJob({ full: !process.argv.includes('--jadwal') });
await odm.disconnect();
process.exit(0);
