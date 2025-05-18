import odm from '../db/pg';

const DATABASE_URL =
	'postgres://USER:PASSWORD@recipesdb.pjmdt.database.net/?retryWrites=true&w=majority&appName=recipesDB';

async function fetchData() {
	try {
		await odm.connect(DATABASE_URL);
		console.log('Connected to PostgreSQL');

		// Fetch articles
		const articles = await odm.connection.db
			.collection('articles')
			.find({})
			.toArray();
		console.log('Articles:', JSON.stringify(articles, null, 2));

		// Fetch organization
		const organization = await odm.connection.db
			.collection('organization')
			.find({})
			.toArray();
		console.log('Organization:', JSON.stringify(organization, null, 2));

		// Fetch settings
		const settings = await odm.connection.db
			.collection('settings')
			.find({})
			.toArray();
		console.log('Settings:', JSON.stringify(settings, null, 2));

		await odm.disconnect();
	} catch (error) {
		console.error('Error:', error);
	}
}

fetchData();
