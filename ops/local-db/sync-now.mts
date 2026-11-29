// Jalankan cermin database sekarang. Bawaan: lengkap; --jadwal: seperti putaran per jam.
//   cd /var/www/hmps && npx tsx ops/local-db/sync-now.mts
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../../db/mongodb';
import { runDbSyncJob } from '../../server/services/db-sync-job';

await connectDB();
await runDbSyncJob({ full: !process.argv.includes('--jadwal') });
await mongoose.disconnect();
process.exit(0);
