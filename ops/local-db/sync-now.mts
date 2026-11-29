// Jalankan cermin database sekarang (tanpa menunggu jadwal 3 jam).
//   cd /var/www/hmps && npx tsx ops/local-db/sync-now.mts
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../../db/mongodb';
import { runDbSyncJob } from '../../server/services/db-sync-job';

await connectDB();
await runDbSyncJob();
await mongoose.disconnect();
process.exit(0);
