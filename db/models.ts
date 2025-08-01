import odm from './pg';

// Variabel untuk mengontrol mode database
let usePostgreSQL = true;

// Konek ke PostgreSQL
const connectDB = async () => {
	try {
		// Jika DISABLE_DATABASE=true, langsung biarkan fallback ke PostgreSQL
		if (process.env.DISABLE_DATABASE === 'true') {
			console.log(
				'PostgreSQL disabled by configuration. Using PostgreSQL instead.'
			);
			usePostgreSQL = false;
			return false;
		}

		// Untuk produksi, gunakan database cloud
		// Contoh URI: postgres://username:password@cluster.database.net/hmti_informatika
		const DATABASE_URL = process.env.DATABASE_URL;

		if (!DATABASE_URL) {
			throw new Error('DATABASE_URL is not defined in environment variables.');
		}

		console.log('Connecting to PostgreSQL...');

		// Tambahkan opsi untuk mencegah timeout koneksi
		await odm.connect(DATABASE_URL, {
			serverSelectionTimeoutMS: 5000, // 5 detik
			connectTimeoutMS: 10000, // 10 detik
		});

		console.log('Connected to PostgreSQL');
		usePostgreSQL = true;
		return true;
	} catch (error) {
		console.error('PostgreSQL connection error:', error);
		console.error(`
    PETUNJUK: 
    
    Untuk menggunakan PostgreSQL, Anda memerlukan koneksi PostgreSQL yang aktif.
    
    1. Untuk pengguna Windows lokal:
       - Instal PostgreSQL dari https://www.database.com/try/download/community
       - Mulai layanan PostgreSQL
       - Gunakan URI: postgres://hmps@127.0.0.1:5432/postgres/hmti_informatika
    
    2. Untuk pengguna database cloud (direkomendasikan):
       - Daftar di https://www.database.com/cloud/atlas
       - Buat cluster gratis
       - Gunakan URI connection string dari database cloud
       - Contoh: postgres://username:password@cluster.database.net/hmti_informatika
    
    Tambahkan DATABASE_URL ke file .env Anda atau DISABLE_DATABASE=true untuk menggunakan PostgreSQL.
    `);

		// Set mode database ke PostgreSQL
		console.log('Menggunakan PostgreSQL sebagai fallback');
		usePostgreSQL = false;
		return false;
	}
};

// Model User
const userSchema = new odm.Schema({
	username: { type: String, required: true, unique: true },
	password: { type: String, required: true },
	name: { type: String, required: true },
	email: { type: String, required: true },
	role: {
		type: String,
		enum: ['owner', 'admin', 'chair', 'vice_chair', 'division_head'],
		default: 'division_head',
	},
	division: { type: String, default: '' },
	lastLogin: { type: Date, default: Date.now },
	createdAt: { type: Date, default: Date.now },
	updatedAt: { type: Date, default: Date.now },
});

// Model Article
const articleSchema = new odm.Schema({
	title: { type: String, required: true },
	excerpt: { type: String, required: true },
	content: { type: String, required: true },
	image: { type: String, required: true },
	imageSource: { type: String, default: 'local' },
	gdriveFileId: { type: String, default: '' },
	tags: [{ type: String }], // Array of tags
	published: { type: Boolean, default: false },
	authorId: {
		type: odm.Schema.Types.ObjectId,
		ref: 'User',
		required: true,
	},
	author: { type: String, required: true },
	createdAt: { type: Date, default: Date.now },
	updatedAt: { type: Date, default: Date.now },
});

// Model Library
const librarySchema = new odm.Schema({
	title: { type: String, required: true },
	description: { type: String, required: true },
	fullDescription: { type: String, required: true },
	images: [{ type: String }],
	type: { type: String, enum: ['photo', 'video'], default: 'photo' },
	authorId: {
		type: odm.Schema.Types.ObjectId,
		ref: 'User',
		required: true,
	},
	createdAt: { type: Date, default: Date.now },
	updatedAt: { type: Date, default: Date.now },
});

// Model Organization
const organizationSchema = new odm.Schema({
	name: { type: String, required: true },
	position: { type: String, required: true },
	period: { type: String, required: true },
	imageUrl: { type: String, required: true },
	createdAt: { type: Date, default: Date.now },
	updatedAt: { type: Date, default: Date.now },
});

// Model Settings
const settingsSchema = new odm.Schema({
	siteName: { type: String, default: 'HMTI UIN Malang' },
	siteTagline: { type: String, default: 'Salam Satu Saudara Informatika' },
	siteDescription: {
		type: String,
		default:
			'Himpunan Mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang',
	},
	aboutUs: { type: String, default: '' },
	visionMission: { type: String, default: '' },
	contactEmail: { type: String, default: 'hmti@uin-malang.ac.id' },
	address: {
		type: String,
		default:
			'Gedung Fakultas Sains dan Teknologi UIN Malang, Jl. Gajayana No.50, Malang',
	},
	enableRegistration: { type: Boolean, default: false },
	maintenanceMode: { type: Boolean, default: false },
	footerText: {
		type: String,
		default:
			'© 2023 Himpunan Mahasiswa Teknik Informatika UIN Malang. All rights reserved.',
	},
	logoUrl: { type: String, default: '/logo.png' },
	chairpersonPhoto: { type: String, default: '' },
	viceChairpersonPhoto: { type: String, default: '' },
	chairpersonName: { type: String, default: '' },
	viceChairpersonName: { type: String, default: '' },
	chairpersonTitle: { type: String, default: 'Ketua Himpunan' },
	viceChairpersonTitle: { type: String, default: 'Wakil Ketua' },
	divisionLogos: {
		intelektual: { type: String, default: '' },
		public_relation: { type: String, default: '' },
		religius: { type: String, default: '' },
		technopreneurship: { type: String, default: '' },
		senor: { type: String, default: '' },
		medinfo: { type: String, default: '' },
	},
	divisionNames: {
		intelektual: { type: String, default: 'Intelektual' },
		public_relation: { type: String, default: 'Public Relation' },
		religius: { type: String, default: 'Religius' },
		technopreneurship: { type: String, default: 'Technopreneurship' },
		senor: { type: String, default: 'Senor' },
		medinfo: { type: String, default: 'Medinfo' },
	},
	divisionHeads: {
		intelektual: {
			name: { type: String, default: '' },
			photo: { type: String, default: '' },
		},
		public_relation: {
			name: { type: String, default: '' },
			photo: { type: String, default: '' },
		},
		religius: {
			name: { type: String, default: '' },
			photo: { type: String, default: '' },
		},
		technopreneurship: {
			name: { type: String, default: '' },
			photo: { type: String, default: '' },
		},
		senor: {
			name: { type: String, default: '' },
			photo: { type: String, default: '' },
		},
		medinfo: {
			name: { type: String, default: '' },
			photo: { type: String, default: '' },
		},
	},
	divisionColors: {
		senor: { type: String, default: 'rgba(255, 152, 0, 0.75)' },
		religius: { type: String, default: 'rgba(76, 175, 80, 0.75)' },
		public_relation: { type: String, default: 'rgba(156, 39, 176, 0.75)' },
		medinfo: { type: String, default: 'rgba(0, 188, 212, 0.75)' },
		technopreneurship: { type: String, default: 'rgba(33, 150, 243, 0.75)' },
		intelektual: { type: String, default: 'rgba(89, 58, 69, 0.75)' },
		leadership: { type: String, default: 'rgba(33, 150, 243, 0.75)' },
	},
	socialLinks: {
		facebook: { type: String, default: 'https://facebook.com/hmtiuinmalang' },
		twitter: { type: String, default: 'https://twitter.com/hmtiuinmalang' },
		instagram: { type: String, default: 'https://instagram.com/hmtiuinmalang' },
		youtube: {
			type: String,
			default: 'https://youtube.com/channel/hmtiuinmalang',
		},
	},
});

// Position Schema - untuk mengelola position per tahun
const positionSchema = new odm.Schema({
	period: { type: String, required: true },
	positions: [
		{
			name: { type: String, required: true },
			order: { type: Number, required: true },
		},
	],
	createdAt: { type: Date, default: Date.now },
	updatedAt: { type: Date, default: Date.now },
});

// Create models
const User = odm.models.User || odm.model('User', userSchema);
const Article =
	odm.models.Article || odm.model('Article', articleSchema);
const Library =
	odm.models.Library || odm.model('Library', librarySchema);
const Organization =
	odm.models.Organization ||
	odm.model('Organization', organizationSchema);
const Settings =
	odm.models.Settings || odm.model('Settings', settingsSchema);

// Create Position model
export const Position =
	odm.models.Position || odm.model('Position', positionSchema);

export { Article, connectDB, Library, Organization, Settings, User, usePostgreSQL };
