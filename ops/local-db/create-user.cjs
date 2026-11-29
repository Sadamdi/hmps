// Buat user aplikasi memakai localhost exception. Sandi dibaca dari env, tidak dicetak.
const { MongoClient } = require(process.cwd() + '/node_modules/mongodb');

(async () => {
	const client = await MongoClient.connect('mongodb://127.0.0.1:27017/?directConnection=true');
	await client.db('admin').command({
		createUser: 'hmps',
		pwd: process.env.HMPS_DB_PASSWORD,
		roles: ['readWriteAnyDatabase', 'dbAdminAnyDatabase', 'clusterMonitor'],
	});
	await client.close();
})().catch((error) => {
	console.error('Gagal membuat user database:', error.codeName || error.message);
	process.exit(1);
});
