import { randomBytes } from 'node:crypto';
import { hashPassword } from '../server/auth';
import { connectDB, User } from './models';

/** Password acak kuat (tanpa karakter mirip). Seed TIDAK lagi memakai password bawaan yang bisa ditebak. */
function randomPassword(): string {
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
	return Array.from(randomBytes(14), (b) => alphabet[b % alphabet.length]).join('');
}

async function seedDatabase() {
	const credentials: { username: string; password: string }[] = [];
	const newPassword = (username: string) => {
		const password = randomPassword();
		credentials.push({ username, password });
		return password;
	};
	console.log('Starting to seed the database...');

	try {
		// Connect to PostgreSQL
		await connectDB();

		// Check if we already have users to avoid duplicating data
		const userCount = await User.countDocuments();
		if (userCount > 0) {
			console.log('Database already has data. Skipping seed process.');
			return;
		}

		// Seed users
		const defaultPassword = await hashPassword(newPassword('owner'));

		// Create users
		const owner = await User.create({
			username: 'owner',
			password: defaultPassword,
			name: 'System Owner',
			email: 'owner@example.com',
			role: 'owner',
		});

		const admin = await User.create({
			username: 'admin',
			password: await hashPassword(newPassword('admin')),
			name: 'Administrator',
			email: 'admin@example.com',
			role: 'admin',
		});

		const chair = await User.create({
			username: 'chair',
			password: await hashPassword(newPassword('chair')),
			name: 'Chairperson',
			email: 'chair@example.com',
			role: 'chair',
		});

		const viceChair = await User.create({
			username: 'vicechair',
			password: await hashPassword(newPassword('vicechair')),
			name: 'Vice Chairperson',
			email: 'vicechair@example.com',
			role: 'vice_chair',
		});

		// Create division heads
		const divisions = [
			'senor',
			'public_relation',
			'religius',
			'technopreneurship',
			'medinfo',
			'intelektual',
		];

		const divisionHeads = await Promise.all(
			divisions.map(async (division) =>
				User.create({
					username: division,
					password: await hashPassword(newPassword(division)),
					name: `${
						division.charAt(0).toUpperCase() + division.slice(1)
					} Division Head`,
					email: `${division}@example.com`,
					role: 'division_head',
					division: division,
				})
			)
		);

		console.log('Users created');
		console.log('Kredensial awal (acak, HANYA tampil sekali — simpan sekarang, lalu ganti di dashboard):');
		for (const c of credentials) console.log(`  ${c.username.padEnd(20)} ${c.password}`);
		console.log('');

		console.log('Database seeded successfully!');
	} catch (error) {
		console.error('Error seeding database:', error);
		process.exit(1);
	}
}

// Run seed
seedDatabase()
	.then(() => {
		console.log('Seed script complete');
		process.exit(0);
	})
	.catch((err) => {
		console.error('Seed script failed:', err);
		process.exit(1);
	});

export default seedDatabase;
