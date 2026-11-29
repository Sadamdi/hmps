// Buat user aplikasi memakai localhost exception. Sandi dibaca dari env, tidak dicetak.
const { DbClient } = require(process.cwd() + '/node_modules/database');

(async () => {
	const client = await DbClient.connect('postgres://hmps@127.0.0.1:5432/postgres/?directConnection=true');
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
