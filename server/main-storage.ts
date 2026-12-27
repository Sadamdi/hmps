import odm from '../db/pg';
import {
	Berita,
	Community,
	Division,
	Event,
	EventYear,
	Feedback,
	FileUpload,
	HomeImages,
	Library,
	Organization,
	Permission,
	Position,
	ProdiContent,
	RegistrationCode,
	Role,
	Settings,
	User,
} from '../db/models';
import { hashPassword } from './auth';
import { divisionPermissionGrants, SOCIAL_FEED_PERMISSIONS } from './division-permissions';
import { DEFAULT_IMAGE_URL } from './constants/default-image';
import { DB_QUERY_MAX_TIME_MS } from './lib/query-limits';
import { deleteFile } from './upload';

// Utility function to convert string/number ID to ObjectId
function toObjectId(id: string | number): odm.Types.ObjectId | null {
	if (!id) return null;

	try {
		// Handle invalid ID values
		if (id === 'undefined' || id === 'null') {
			console.error(`Invalid ID value: ${id}`);
			return null;
		}

		// If ID is a number from PostgreSQL (such as 1, 2, 3)
		// Use this number as a seed for a consistent ObjectId
		if (typeof id === 'number' || (!isNaN(Number(id)) && Number(id) < 100)) {
			// Create a string ID with 0 padding for consistent IDs
			// Example: ID 1 → "000000000001", ID 42 → "000000000042"
			const paddedId = id.toString().padStart(24, '0');
			return new odm.Types.ObjectId(paddedId);
		}

		// Check if ID is valid ObjectId format
		if (!odm.Types.ObjectId.isValid(id.toString())) {
			console.error(`Invalid ObjectId format: ${id}`);
			return null;
		}

		// If ID is already in ObjectId format, use it directly
		return new odm.Types.ObjectId(id.toString());
	} catch (error) {
		console.error(`Error converting ID: ${id}`, error);
		return null;
	}
}

type PaginationOptions = {
	page?: number;
	limit?: number;
	/** Hanya untuk Library: item published atau dokumen lama tanpa field */
	publishedOnly?: boolean;
};

function libraryPublishedFilter(): Record<string, unknown> {
	return {
		$or: [{ published: true }, { published: { $exists: false } }],
	};
}

function applyPagination<T>(query: any, options?: PaginationOptions) {
	const page = options?.page;
	const limit = options?.limit;
	if (!page || !limit || page < 1 || limit < 1) {
		return query;
	}
	return query.skip((page - 1) * limit).limit(limit);
}

// User functions
async function getAllUsers(options?: PaginationOptions): Promise<any[]> {
	const query = User.find().select('-password');
	return await applyPagination(query, options).lean();
}

async function getUserById(id: string | number): Promise<any | null> {
	if (!id) return null;
	try {
		// Convert ID to ObjectId (handles both string PostgreSQL IDs and numeric PostgreSQL IDs)
		const objectId = toObjectId(id);
		if (!objectId) return null;

		return await User.findById(objectId).lean();
	} catch (error) {
		console.error('Error getting user by ID:', error);
		return null;
	}
}

async function getUserByUsername(username: string): Promise<any | null> {
	if (!username) return null;
	return await User.findOne({ username }).lean();
}

async function getUserByUsernameOrEmail(
	identifier: string,
): Promise<any | null> {
	if (!identifier) return null;
	const byUsername = await User.findOne({ username: identifier }).lean();
	if (byUsername) return byUsername;
	return await getUniqueUserByEmail(identifier);
}

async function getUserByEmail(email: string): Promise<any | null> {
	if (!email) return null;
	return await User.findOne({ email: email.trim().toLowerCase() }).lean();
}

/**
 * User untuk login via email: hanya bila email itu dipakai TEPAT satu akun. Email bersama
 * (mis. email organisasi dipakai beberapa akun) tidak boleh dipakai login — hasil findOne
 * tidak deterministik dan bisa mendarat di akun lain (mis. `admin`).
 */
async function getUniqueUserByEmail(email: string): Promise<any | null> {
	if (!email) return null;
	const rows = await User.find({ email: email.trim().toLowerCase() }).limit(2).lean();
	return rows.length === 1 ? rows[0] : null;
}

async function createUser(userData: any): Promise<any> {
	// Hash password if provided
	if (userData.password) {
		userData.password = await hashPassword(userData.password);
	}

	// Set created and updated timestamps
	userData.createdAt = new Date();
	userData.updatedAt = new Date();

	const newUser = new User(userData);
	return await newUser.save();
}

async function updateUser(id: string | number, userData: any): Promise<any> {
	// Hash password if provided
	if (userData.password) {
		userData.password = await hashPassword(userData.password);
	}

	// Set updated timestamp
	userData.updatedAt = new Date();

	// Convert ID to ObjectId (handles both string PostgreSQL IDs and numeric PostgreSQL IDs)
	const objectId = toObjectId(id);
	if (!objectId) return null;

	return await User.findByIdAndUpdate(
		objectId,
		{ $set: userData },
		{ new: true, runValidators: true },
	)
		.select('-password')
		.lean();
}

async function deleteUser(id: string | number): Promise<void> {
	// Convert ID to ObjectId
	const objectId = toObjectId(id);
	if (!objectId) return;

	await User.findByIdAndDelete(objectId);
}

async function getAllBerita(options?: PaginationOptions): Promise<any[]> {
	const query = Berita.find().sort({ createdAt: -1 });
	return await applyPagination(query, options).lean();
}

async function getPublishedBerita(options?: PaginationOptions): Promise<any[]> {
	const query = Berita.find({ published: true })
		.sort({ createdAt: -1 })
		.maxTimeMS(DB_QUERY_MAX_TIME_MS);
	return await applyPagination(query, options).lean();
}

async function getBeritaByAuthorId(authorId: string | number): Promise<any[]> {
	const objectId = toObjectId(authorId);
	if (!objectId) return [];

	return await Berita.find({ authorId: objectId })
		.sort({ createdAt: -1 })
		.lean();
}

async function getBeritaById(id: string | number): Promise<any | null> {
	if (!id) return null;
	try {
		const objectId = toObjectId(id);
		if (!objectId) return null;

		return await Berita.findById(objectId).lean();
	} catch (error) {
		console.error('Error getting berita by ID:', error);
		return null;
	}
}

async function getBeritaBySlug(slug: string): Promise<any | null> {
	if (!slug) return null;
	try {
		return await Berita.findOne({ slug }).lean();
	} catch (error) {
		console.error('Error getting berita by slug:', error);
		return null;
	}
}

async function createBerita(beritaData: any): Promise<any> {
	if (beritaData.authorId) {
		const objectId = toObjectId(beritaData.authorId);
		if (objectId) {
			beritaData.authorId = objectId;
		}
	}

	beritaData.createdAt = new Date();
	beritaData.updatedAt = new Date();

	const newBerita = new Berita(beritaData);
	return await newBerita.save();
}

async function updateBerita(
	id: string | number,
	beritaData: any,
): Promise<any> {
	beritaData.updatedAt = new Date();

	if (Array.isArray(beritaData.relatedGalleryIds)) {
		beritaData.relatedGalleryIds = beritaData.relatedGalleryIds
			.map((x: string) => toObjectId(x))
			.filter(Boolean);
	}

	const objectId = toObjectId(id);
	if (!objectId) return null;

	return await Berita.findByIdAndUpdate(
		objectId,
		{ $set: beritaData },
		{ new: true, runValidators: true },
	).lean();
}

async function deleteBerita(id: string | number): Promise<void> {
	const objectId = toObjectId(id);
	if (!objectId) return;

	await Berita.findByIdAndDelete(objectId);
}

async function getBeritaCount(): Promise<number> {
	return await Berita.countDocuments(
		{},
		{ maxTimeMS: DB_QUERY_MAX_TIME_MS },
	);
}

// Library functions
const LIBRARY_SORT = { activityDate: -1 as const, createdAt: -1 as const };

async function getAllLibraryItems(options?: PaginationOptions): Promise<any[]> {
	const filter =
		options?.publishedOnly === true ? libraryPublishedFilter() : {};
	const query = Library.find(filter).sort(LIBRARY_SORT);
	return await applyPagination(query, options).lean();
}

async function getPublishedLibraryItems(): Promise<any[]> {
	return await Library.find(libraryPublishedFilter()).sort(LIBRARY_SORT).lean();
}

async function getLibraryItemsByAuthorId(
	authorId: string | number,
): Promise<any[]> {
	const objectId = toObjectId(authorId);
	if (!objectId) return [];

	return await Library.find({ authorId: objectId }).sort(LIBRARY_SORT).lean();
}

async function getLibraryItemById(id: string | number): Promise<any | null> {
	if (!id) return null;
	try {
		// Convert ID to ObjectId (handles both string PostgreSQL IDs and numeric PostgreSQL IDs)
		const objectId = toObjectId(id);
		if (!objectId) return null;

		return await Library.findById(objectId).lean();
	} catch (error) {
		console.error('Error getting library item by ID:', error);
		return null;
	}
}

async function createLibraryItem(itemData: any): Promise<any> {
	// Convert authorId to ObjectId if it's a string or number
	if (itemData.authorId) {
		const objectId = toObjectId(itemData.authorId);
		if (objectId) {
			itemData.authorId = objectId;
		}
	}
	if (Array.isArray(itemData.relatedEventIds)) {
		itemData.relatedEventIds = itemData.relatedEventIds
			.map((id: string) => toObjectId(id))
			.filter(Boolean);
	}
	if (Array.isArray(itemData.relatedBeritaIds)) {
		itemData.relatedBeritaIds = itemData.relatedBeritaIds
			.map((id: string) => toObjectId(id))
			.filter(Boolean);
	}

	// Set created and updated timestamps
	itemData.createdAt = new Date();
	itemData.updatedAt = new Date();

	const newItem = new Library(itemData);
	return await newItem.save();
}

async function updateLibraryItem(
	id: string | number,
	itemData: any,
): Promise<any> {
	// Set updated timestamp
	itemData.updatedAt = new Date();

	if (Array.isArray(itemData.relatedEventIds)) {
		itemData.relatedEventIds = itemData.relatedEventIds
			.map((x: string) => toObjectId(x))
			.filter(Boolean);
	}
	if (Array.isArray(itemData.relatedBeritaIds)) {
		itemData.relatedBeritaIds = itemData.relatedBeritaIds
			.map((x: string) => toObjectId(x))
			.filter(Boolean);
	}

	// Convert ID to ObjectId (handles both string PostgreSQL IDs or numeric PostgreSQL IDs)
	const objectId = toObjectId(id);
	if (!objectId) return null;

	return await Library.findByIdAndUpdate(
		objectId,
		{ $set: itemData },
		{ new: true, runValidators: true },
	).lean();
}

async function deleteLibraryItem(id: string | number): Promise<void> {
	// Convert ID to ObjectId
	const objectId = toObjectId(id);
	if (!objectId) return;

	await Library.findByIdAndDelete(objectId);
}

async function getLibraryItemsCount(opts?: {
	publishedOnly?: boolean;
}): Promise<number> {
	if (opts?.publishedOnly) {
		return await Library.countDocuments(libraryPublishedFilter());
	}
	return await Library.countDocuments();
}

// Organization functions
async function getOrganizationMembersByPeriod(
	period: string,
	options?: PaginationOptions,
): Promise<any[]> {
	const query = Organization.find({ period }).sort({ position: 1 });
	return await applyPagination(query, options).lean();
}

async function getOrganizationPeriods(): Promise<string[]> {
	// Digabung: periode yang belum tercatat tetapi sudah ada orangnya tidak boleh hilang saat periode baru dibuat
	const [recorded, used] = await Promise.all([getPeriodsModel().find().select('period').lean(), Organization.distinct('period')]);
	const periods = new Set<string>([...recorded.map((p: any) => p.period), ...used].filter(Boolean));
	return Array.from(periods).sort().reverse();
}

// Create Periods model once
let PeriodsModel: any = null;
function getPeriodsModel() {
	if (!PeriodsModel) {
		try {
			PeriodsModel = odm.model('Periods');
		} catch (error) {
			// Model doesn't exist yet, create it
			PeriodsModel = odm.model(
				'Periods',
				new odm.Schema({
					period: { type: String, required: true, unique: true },
					createdAt: { type: Date, default: Date.now },
				}),
			);
		}
	}
	return PeriodsModel;
}

async function createOrganizationPeriod(period: string): Promise<any> {
	try {
		const Periods = getPeriodsModel();
		const newPeriod = new Periods({ period });
		return await newPeriod.save();
	} catch (error) {
		console.error('Error creating organization period:', error);
		throw error;
	}
}

async function deleteOrganizationPeriod(period: string): Promise<void> {
	try {
		const Periods = getPeriodsModel();
		await Periods.deleteOne({ period });
	} catch (error) {
		console.error('Error deleting organization period:', error);
		throw error;
	}
}

async function getOrganizationMemberById(
	id: string | number,
): Promise<any | null> {
	if (!id) return null;
	try {
		// Convert ID to ObjectId (handles both string PostgreSQL IDs and numeric PostgreSQL IDs)
		const objectId = toObjectId(id);
		if (!objectId) return null;

		return await Organization.findById(objectId).lean();
	} catch (error) {
		console.error('Error getting organization member by ID:', error);
		return null;
	}
}

async function createOrganizationMember(memberData: any): Promise<any> {
	// Set created and updated timestamps
	memberData.createdAt = new Date();
	memberData.updatedAt = new Date();

	const newMember = new Organization(memberData);
	return await newMember.save();
}

async function updateOrganizationMember(
	id: string | number,
	memberData: any,
): Promise<any> {
	// Set updated timestamp
	memberData.updatedAt = new Date();

	// Convert ID to ObjectId (handles both string PostgreSQL IDs and numeric PostgreSQL IDs)
	const objectId = toObjectId(id);
	if (!objectId) return null;

	return await Organization.findByIdAndUpdate(
		objectId,
		{ $set: memberData },
		{ new: true, runValidators: true },
	).lean();
}

async function deleteOrganizationMember(id: string | number): Promise<void> {
	// Convert ID to ObjectId
	const objectId = toObjectId(id);
	if (!objectId) return;

	await Organization.findByIdAndDelete(objectId);
}

async function deleteOrganizationMembersByPeriod(
	period: string,
): Promise<void> {
	await Organization.deleteMany({ period });
}

async function getOrganizationMembersCount(): Promise<number> {
	return await Organization.countDocuments();
}

async function getOrganizationActiveMembersCount(): Promise<number> {
	const periods = await getOrganizationPeriods();
	if (periods.length === 0) return 0;
	const latestPeriod = periods[0];
	return await Organization.countDocuments({ period: latestPeriod });
}

async function getOrganizationAlumniMembersCount(): Promise<number> {
	const periods = await getOrganizationPeriods();
	if (periods.length <= 1) return 0;
	const latestPeriod = periods[0];
	return await Organization.countDocuments({ period: { $ne: latestPeriod } });
}

// Position functions
async function getPositionsByPeriod(
	period: string,
): Promise<{ name: string; order: number }[]> {
	const positionRecord = (await Position.findOne({ period }).lean()) as any;
	return positionRecord && positionRecord.positions
		? positionRecord.positions
		: [];
}

async function getAllPositions(): Promise<
	{ period: string; positions: { name: string; order: number }[] }[]
> {
	const positions = await Position.find().sort({ period: -1 }).lean();
	return positions.map((pos: any) => ({
		period: pos.period,
		positions: pos.positions || [],
	}));
}

async function createPositionsForPeriod(
	period: string,
	positions: { name: string; order: number }[],
): Promise<any> {
	// Check if positions already exist for this period
	const existing = await Position.findOne({ period });

	if (existing) {
		// Update existing positions
		return await Position.findByIdAndUpdate(
			existing._id,
			{
				$set: {
					positions,
					updatedAt: new Date(),
				},
			},
			{ new: true, runValidators: true },
		).lean();
	} else {
		// Create new positions
		const newPositions = new Position({
			period,
			positions,
			createdAt: new Date(),
			updatedAt: new Date(),
		});
		return await newPositions.save();
	}
}

async function deletePositionsForPeriod(period: string): Promise<void> {
	await Position.deleteOne({ period });
}

async function copyPositionsFromPeriod(
	sourcePeriod: string,
	targetPeriod: string,
): Promise<any> {
	const sourcePositions = (await Position.findOne({
		period: sourcePeriod,
	}).lean()) as any;

	if (!sourcePositions) {
		throw new Error(`No positions found for period ${sourcePeriod}`);
	}

	return await createPositionsForPeriod(
		targetPeriod,
		(sourcePositions as any).positions || [],
	);
}

// Settings functions
async function getSettings(): Promise<any> {
	// Try to get existing settings
	const settingsRecord = await Settings.findOne();

	if (settingsRecord) {
		return settingsRecord;
	} else {
		// Create default settings if none exist
		return await resetSettings();
	}
}

async function updateSettings(settingsData: any): Promise<any> {
	// Check if settings exist
	const existingSettings = await Settings.findOne();

	if (existingSettings) {
		// Update existing settings
		return await Settings.findByIdAndUpdate(
			existingSettings._id,
			{ $set: settingsData },
			{ new: true, runValidators: true },
		).lean();
	} else {
		// Create new settings
		const newSettings = new Settings(settingsData);
		return await newSettings.save();
	}
}

async function resetSettings(): Promise<any> {
	// Delete any existing settings
	await Settings.deleteMany({});

	// Create default settings
	const defaultSettings = new Settings();
	return await defaultSettings.save();
}

// ── HomeImages functions ──

async function getAllHomeImages() {
	return await HomeImages.find().sort({ year: -1 });
}

async function getActiveHomeImages() {
	const active = await HomeImages.findOne({ isActive: true });
	if (active) return active;
	// Fallback: return the latest year
	return await HomeImages.findOne().sort({ year: -1 });
}

async function getHomeImagesByYear(year: number) {
	return await HomeImages.findOne({ year });
}

async function createHomeImages(data: any) {
	const doc = new HomeImages(data);
	return await doc.save();
}

async function updateHomeImages(year: number, data: any) {
	return await HomeImages.findOneAndUpdate(
		{ year },
		{ $set: data },
		{ new: true },
	);
}

async function deleteHomeImages(year: number) {
	return await HomeImages.findOneAndDelete({ year });
}

async function setActiveHomeImages(year: number) {
	await HomeImages.updateMany({}, { $set: { isActive: false } });
	return await HomeImages.findOneAndUpdate(
		{ year },
		{ $set: { isActive: true } },
		{ new: true },
	);
}

async function copyHomeImages(
	sourceYear: number,
	targetYear: number,
	overwrite: boolean,
) {
	const source = await HomeImages.findOne({ year: sourceYear });
	if (!source) throw new Error(`Source year ${sourceYear} not found`);

	const existing = await HomeImages.findOne({ year: targetYear });
	if (existing && !overwrite)
		throw new Error(`Target year ${targetYear} already exists`);

	const copyData = {
		year: targetYear,
		isActive: false,
		desktopMode: source.desktopMode,
		desktopBannerSource: source.desktopBannerSource || 'classic',
		bennerfull: source.bennerfull,
		orang: source.orang,
		desktopBackground: source.desktopBackground || '',
		banners: source.banners ? JSON.parse(JSON.stringify(source.banners)) : {},
		people: (source as any).people
			? JSON.parse(JSON.stringify((source as any).people))
			: {},
	};

	if (existing) {
		return await HomeImages.findOneAndUpdate(
			{ year: targetYear },
			{ $set: copyData },
			{ new: true },
		);
	}
	return await createHomeImages(copyData);
}

async function updateHomeImageSlot(year: number, slot: string, url: string) {
	const topLevelSlots = ['bennerfull', 'orang', 'desktopBackground'];
	const updateField = topLevelSlots.includes(slot)
		? { [slot]: url }
		: { [`banners.${slot}`]: url };

	return await HomeImages.findOneAndUpdate(
		{ year },
		{ $set: updateField },
		{ new: true },
	);
}

async function updateHomeImagePersonSlot(
	year: number,
	slot: string,
	url: string,
) {
	return await HomeImages.findOneAndUpdate(
		{ year },
		{ $set: { [`people.${slot}`]: url } },
		{ new: true },
	);
}

async function seedDefaultHomeImages() {
	const existing = await HomeImages.findOne({ year: 2025 });
	if (existing) return existing;

	return await createHomeImages({
		year: 2025,
		isActive: true,
		desktopMode: 'bennerfull',
		bennerfull: DEFAULT_IMAGE_URL,
		orang: DEFAULT_IMAGE_URL,
		banners: {
			ketua: '/attached_assets/benner/ketua.webp',
			wakil_ketua: '/attached_assets/benner/wakil.webp',
			intelektual: '/attached_assets/benner/intelek.webp',
			public_relation: '/attached_assets/benner/pr.webp',
			technopreneurship: '/attached_assets/benner/techno.webp',
			senor: '/attached_assets/benner/senor.webp',
			medinfo: '/attached_assets/benner/medinfo.webp',
			religius: '/attached_assets/benner/religius.webp',
		},
	});
}

// ── EventYear functions ──

async function getAllEventYears(): Promise<any[]> {
	return await EventYear.find().sort({ year: -1 }).lean();
}

async function getEventYearById(id: string): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await EventYear.findById(objectId).lean();
}

async function getActiveEventYear(): Promise<any | null> {
	return await EventYear.findOne({ isActiveOnHome: true }).lean();
}

async function createEventYear(data: any): Promise<any> {
	const doc = new EventYear(data);
	return await doc.save();
}

async function updateEventYear(id: string, data: any): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await EventYear.findByIdAndUpdate(
		objectId,
		{ $set: data },
		{ new: true, runValidators: true },
	).lean();
}

async function deleteEventYear(id: string): Promise<void> {
	const objectId = toObjectId(id);
	if (!objectId) return;
	await Event.deleteMany({ yearId: objectId });
	await EventYear.findByIdAndDelete(objectId);
}

async function setActiveEventYear(id: string): Promise<any | null> {
	await EventYear.updateMany({}, { $set: { isActiveOnHome: false } });
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await EventYear.findByIdAndUpdate(
		objectId,
		{ $set: { isActiveOnHome: true } },
		{ new: true },
	).lean();
}

// ── Event functions ──

async function getEventsByYear(
	year: number,
	parentOnly = false,
	publishedOnly = true,
): Promise<{ yearDoc: any; events: any[] } | null> {
	const yearDoc = await EventYear.findOne({ year }).lean();
	if (!yearDoc) return null;
	const filter: any = { yearId: (yearDoc as any)._id };
	if (parentOnly) filter.parentId = null;
	if (publishedOnly) filter.published = true;
	const events = await Event.find(filter)
		.populate('relatedBerita', '_id title slug')
		.sort({ month: 1, startDate: 1 })
		.lean();
	return { yearDoc, events };
}

async function getEventsByYearId(
	yearId: string,
	parentId?: string | null,
	authorId?: string | null,
): Promise<any[]> {
	const yOid = toObjectId(yearId);
	if (!yOid) return [];
	const filter: any = { yearId: yOid };
	if (parentId === null || parentId === undefined) {
		filter.parentId = null;
	} else if (parentId) {
		const pOid = toObjectId(parentId);
		if (!pOid) return [];
		filter.parentId = pOid;
	}
	if (authorId) {
		const aOid = toObjectId(authorId);
		if (aOid) filter.createdBy = aOid;
	}
	return await Event.find(filter)
		.populate('relatedBerita', '_id title slug')
		.sort({ month: 1, startDate: 1 })
		.lean();
}

async function getEventById(id: string): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await Event.findById(objectId)
		.populate('relatedBerita', '_id title slug')
		.lean();
}

async function getEventWithChildren(id: string): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	const event = await Event.findById(objectId)
		.populate('relatedBerita', '_id title slug')
		.lean();
	if (!event) return null;
	const children = await Event.find({ parentId: objectId })
		.populate('relatedBerita', '_id title slug')
		.sort({ startDate: 1 })
		.lean();
	return { ...event, children };
}

async function getEventsForHome(): Promise<any | null> {
	const activeYears = await EventYear.find({ isActiveOnHome: true })
		.sort({ year: 1 })
		.lean();
	if (!activeYears || activeYears.length === 0) return null;

	const buildYearEntry = async (activeYear: any) => {
		const topEvents = await Event.find({
			yearId: activeYear._id,
			parentId: null,
			published: true,
		})
			.populate('relatedBerita', '_id title slug')
			.sort({ month: 1, startDate: 1 })
			.lean();

		const topIds = topEvents.map((e: any) => e._id);
		const children = await Event.find({
			parentId: { $in: topIds },
			published: true,
		})
			.populate('relatedBerita', '_id title slug')
			.sort({ startDate: 1 })
			.lean();

		const childMap = new Map<string, any[]>();
		for (const c of children) {
			const pid = (c as any).parentId.toString();
			if (!childMap.has(pid)) childMap.set(pid, []);
			childMap.get(pid)!.push(c);
		}

		const eventsWithChildren = topEvents.map((e: any) => ({
			...e,
			children: childMap.get(e._id.toString()) || [],
		}));

		return { year: activeYear, events: eventsWithChildren };
	};

	const yearEntries = await Promise.all(activeYears.map(buildYearEntry));

	// Return both legacy shape (single) and new multi-year shape
	// Client handles both
	return {
		// Legacy compat: use the most recent year
		year: activeYears[activeYears.length - 1],
		events: yearEntries[yearEntries.length - 1]?.events || [],
		// New multi-year
		years: yearEntries,
	};
}

async function toggleEventYearActive(
	id: string,
	active: boolean,
): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await EventYear.findByIdAndUpdate(
		objectId,
		{ $set: { isActiveOnHome: active } },
		{ new: true },
	).lean();
}

async function getPublishedEventsAllYears(): Promise<any[]> {
	const events = await Event.find({ published: true, parentId: null })
		.populate('yearId', 'year')
		.populate('relatedBerita', '_id title slug')
		.sort({ startDate: -1 })
		.lean();
	return events;
}

async function getEventsByBeritaId(beritaId: string): Promise<any[]> {
	const aOid = toObjectId(beritaId);
	if (!aOid) return [];
	const events = await Event.find({ relatedBerita: aOid })
		.populate('yearId', 'year')
		.select('_id title yearId startDate endDate published')
		.lean();
	return events;
}

async function createEvent(data: any): Promise<any> {
	if (data.yearId) {
		const yOid = toObjectId(data.yearId);
		if (yOid) data.yearId = yOid;
	}
	if (data.parentId) {
		const pOid = toObjectId(data.parentId);
		if (pOid) data.parentId = pOid;
	}
	if (data.createdBy) {
		const uOid = toObjectId(data.createdBy);
		if (uOid) data.createdBy = uOid;
	}
	if (Array.isArray(data.relatedBerita)) {
		data.relatedBerita = data.relatedBerita
			.map((id: string) => toObjectId(id))
			.filter(Boolean);
	}
	if (Array.isArray(data.relatedGalleryIds)) {
		data.relatedGalleryIds = data.relatedGalleryIds
			.map((id: string) => toObjectId(id))
			.filter(Boolean);
	}
	const doc = new Event(data);
	return await doc.save();
}

async function updateEvent(id: string, data: any): Promise<any | null> {
	if (Array.isArray(data.relatedGalleryIds)) {
		data.relatedGalleryIds = data.relatedGalleryIds
			.map((x: string) => toObjectId(x))
			.filter(Boolean);
	}
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await Event.findByIdAndUpdate(
		objectId,
		{ $set: data },
		{ new: true, runValidators: true },
	).lean();
}

async function deleteEvent(id: string): Promise<void> {
	const objectId = toObjectId(id);
	if (!objectId) return;
	await Event.deleteMany({ parentId: objectId });
	await Event.findByIdAndDelete(objectId);
}

async function getEventsCount(yearId?: string): Promise<number> {
	if (yearId) {
		const yOid = toObjectId(yearId);
		if (!yOid) return 0;
		return await Event.countDocuments({ yearId: yOid });
	}
	return await Event.countDocuments();
}

// ── Copy & Attach helpers ──

/**
 * Parses Indonesian-format date strings from berita content.
 * Returns { startDate, endDate, month } or null if not found.
 */
function parseIndonesianDateFromContent(
	content: string,
	fallback: Date,
): { startDate: Date; endDate: Date; month: number } {
	const MONTHS: Record<string, number> = {
		januari: 0,
		februari: 1,
		maret: 2,
		april: 3,
		mei: 4,
		juni: 5,
		juli: 6,
		agustus: 7,
		september: 8,
		oktober: 9,
		november: 10,
		desember: 11,
	};

	// Try range pattern: "1–31 Maret 2025" or "1-31 Maret 2025"
	const rangeRegex =
		/(\d{1,2})\s*[-–]\s*(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(\d{4})/i;
	const rangeMatch = content.replace(/<[^>]*>/g, ' ').match(rangeRegex);
	if (rangeMatch) {
		const day1 = parseInt(rangeMatch[1], 10);
		const day2 = parseInt(rangeMatch[2], 10);
		const monthIdx = MONTHS[rangeMatch[3].toLowerCase()];
		const year = parseInt(rangeMatch[4], 10);
		if (monthIdx !== undefined) {
			const start = new Date(year, monthIdx, day1);
			const end = new Date(year, monthIdx, day2);
			return { startDate: start, endDate: end, month: monthIdx + 1 };
		}
	}

	// Try single date: "1 Maret 2025"
	const singleRegex =
		/(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(\d{4})/i;
	const singleMatch = content.replace(/<[^>]*>/g, ' ').match(singleRegex);
	if (singleMatch) {
		const day = parseInt(singleMatch[1], 10);
		const monthIdx = MONTHS[singleMatch[2].toLowerCase()];
		const year = parseInt(singleMatch[3], 10);
		if (monthIdx !== undefined) {
			const d = new Date(year, monthIdx, day);
			return { startDate: d, endDate: d, month: monthIdx + 1 };
		}
	}

	// Fallback
	const m = fallback.getMonth() + 1;
	return { startDate: fallback, endDate: fallback, month: m };
}

async function copyEventToBerita(
	eventId: string,
	userId: string,
	userDisplayName: string,
	options: { copyAttachments?: boolean } = {},
): Promise<any> {
	const event = (await Event.findById(toObjectId(eventId))
		.populate('relatedBerita', '_id title slug')
		.lean()) as any;
	if (!event) throw new Error('Event not found');

	// Build excerpt from description (strip HTML, max 200 chars)
	const plainDesc = (event.description || '').replace(/<[^>]*>/g, '').trim();
	const excerpt =
		plainDesc.length > 200
			? plainDesc.slice(0, 197) + '...'
			: plainDesc || event.title;

	// Derive year from startDate
	const startYear = event.startDate
		? new Date(event.startDate).getFullYear()
		: new Date().getFullYear();
	const MONTH_NAMES = [
		'Januari',
		'Februari',
		'Maret',
		'April',
		'Mei',
		'Juni',
		'Juli',
		'Agustus',
		'September',
		'Oktober',
		'November',
		'Desember',
	];
	const monthName = MONTH_NAMES[(event.month || 1) - 1] || '';

	// Build content including date info header
	let contentHeader =
		`<p><strong>Tanggal:</strong> ${event.startDate ? new Date(event.startDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}` +
		(event.endDate && event.endDate.toString() !== event.startDate?.toString()
			? ` – ${new Date(event.endDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`
			: '') +
		`</p>`;

	const beritaAttachmentsFromEvent: any[] = [];
	if (
		options.copyAttachments &&
		event.attachments &&
		event.attachments.length > 0
	) {
		for (const att of event.attachments) {
			beritaAttachmentsFromEvent.push({
				name: att.name,
				url: att.url,
				type: att.type || 'file',
				source: att.source || 'local',
			});
		}
	}

	const content = contentHeader + (event.description || '');

	// Generate unique slug
	const baseSlug = event.title
		.toLowerCase()
		.replace(/[^a-z0-9\s-]/g, '')
		.replace(/\s+/g, '-')
		.slice(0, 80);
	const slug = `${baseSlug}-event-${startYear}-${Date.now()}`;

	const uOid = toObjectId(userId);

	const beritaData: any = {
		title: event.title,
		slug,
		excerpt,
		content,
		image: event.thumbnail || '',
		imageSource: event.thumbnailSource || 'local',
		tags: [`event-${startYear}`, monthName.toLowerCase()].filter(Boolean),
		published: false,
		authorId: uOid,
		author: userDisplayName,
		sourceEventId: event._id,
		attachments: beritaAttachmentsFromEvent,
		createdAt: event.startDate || new Date(),
		updatedAt: new Date(),
	};

	const newBerita = new Berita(beritaData);
	const saved = await newBerita.save();

	await Event.findByIdAndUpdate(event._id, {
		$addToSet: { relatedBerita: saved._id },
	});

	return saved;
}

async function copyBeritaToEvent(
	beritaId: string,
	userId: string,
	options: {
		year?: number;
		parentEventId?: string;
		copyAttachments?: boolean;
	} = {},
): Promise<any> {
	const item = (await Berita.findById(toObjectId(beritaId)).lean()) as any;
	if (!item) throw new Error('Berita not found');

	const targetYear = options.year || new Date(item.createdAt).getFullYear();

	let yearDoc = (await EventYear.findOne({ year: targetYear }).lean()) as any;
	if (!yearDoc) {
		const newYear = new EventYear({ year: targetYear, isActiveOnHome: false });
		yearDoc = await newYear.save();
	}

	const { startDate, endDate, month } = parseIndonesianDateFromContent(
		item.content,
		new Date(item.createdAt),
	);

	const parentId = options.parentEventId
		? toObjectId(options.parentEventId)
		: null;
	const uOid = toObjectId(userId);

	const attachments: any[] = [];
	if (options.copyAttachments) {
		if (item.image) {
			attachments.push({
				name: 'Gambar Berita',
				url: item.image,
				type: 'image',
				source: item.imageSource || 'local',
			});
		}
		if (Array.isArray(item.attachments)) {
			for (const att of item.attachments) {
				if (!att?.url || !att?.name) continue;
				attachments.push({
					name: att.name,
					url: att.url,
					type: att.type || 'file',
					source: att.source || 'local',
				});
			}
		}
	}

	const eventData: any = {
		yearId: (yearDoc as any)._id,
		parentId,
		title: item.title,
		description: item.content,
		thumbnail: item.image || '',
		thumbnailSource: item.imageSource || 'local',
		startDate,
		endDate,
		month,
		attachments,
		published: false,
		createdBy: uOid,
		relatedBerita: [toObjectId(beritaId)],
		sourceBeritaId: toObjectId(beritaId),
	};

	const newEvent = new Event(eventData);
	const saved = await newEvent.save();
	return { event: saved, year: (yearDoc as any).year };
}

async function attachBeritaToEvent(
	eventId: string,
	beritaId: string,
	options: { copyFiles?: boolean } = {},
): Promise<any> {
	const aOid = toObjectId(beritaId);
	const eOid = toObjectId(eventId);
	if (!aOid || !eOid) throw new Error('Invalid IDs');

	const update: any = { $addToSet: { relatedBerita: aOid } };

	if (options.copyFiles) {
		const item = (await Berita.findById(aOid).lean()) as any;
		if (item?.image) {
			update.$push = {
				attachments: {
					name: `Gambar: ${item.title}`,
					url: item.image,
					type: 'image',
					source: item.imageSource || 'local',
				},
			};
		}
	}

	return await Event.findByIdAndUpdate(eOid, update, { new: true }).lean();
}

async function detachBeritaFromEvent(
	eventId: string,
	beritaId: string,
): Promise<any> {
	const aOid = toObjectId(beritaId);
	const eOid = toObjectId(eventId);
	if (!aOid || !eOid) throw new Error('Invalid IDs');
	return await Event.findByIdAndUpdate(
		eOid,
		{ $pull: { relatedBerita: aOid } },
		{ new: true },
	).lean();
}

// ─── ProdiContent CRUD ───

async function getProdiContent(): Promise<any> {
	let doc = await ProdiContent.findOne();
	if (!doc) {
		doc = await ProdiContent.create({});
	}
	return doc;
}

function normalizeCurriculumLevel(level: unknown): 's1' | 's2' {
	return level === 's2' ? 's2' : 's1';
}

function entriesForLevel(entries: any[], level: 's1' | 's2'): any[] {
	return (entries ?? []).filter(
		(e: any) => normalizeCurriculumLevel(e?.level) === level,
	);
}

/**
 * Laboratorium pengajaran yang kosong diisi kembali dari salinan resminya, kecuali pengurus sendiri yang mengosongkannya.
 * Basis data yang belum pernah disinkronkan dibiarkan kosong.
 */
async function restoreTeachingLabs(doc: any): Promise<void> {
	const labs = doc.content?.laboratories;
	if (!labs?.research?.length || labs.teaching?.length || doc.overrides?.laboratories?.teachingCleared === true) return;
	const { TEACHING_LABS } = await import('./data/prodi-teaching-labs');
	doc.content.laboratories.teaching = TEACHING_LABS;
	await ProdiContent.updateOne({ _id: doc._id }, { $set: { 'content.laboratories.teaching': TEACHING_LABS } });
}

async function getProdiContentPublic(): Promise<any> {
	await ensureCurriculumByYearMigrated();
	const doc = await getProdiContent();
	await restoreTeachingLabs(doc);
	const content = doc.content ? JSON.parse(JSON.stringify(doc.content)) : {};
	const entries: any[] = doc.curriculumByYear ?? [];
	const s1Entries = entriesForLevel(entries, 's1');
	const s2Entries = entriesForLevel(entries, 's2');
	const availableYears = s1Entries
		.map((e: any) => e.academicYear as number)
		.sort((a: number, b: number) => b - a);
	const activeYear = resolveActiveCurriculumYear(s1Entries);
	const s2Years = s2Entries
		.map((e: any) => e.academicYear as number)
		.sort((a: number, b: number) => b - a);
	const s2Active = resolveActiveCurriculumYear(s2Entries);
	content.curriculumMeta = {
		availableYears,
		activeYear,
		levels: {
			s1: { availableYears, activeYear, label: 'S1 Teknik Informatika' },
			s2: {
				availableYears: s2Years,
				activeYear: s2Active,
				label: 'S2 Magister Informatika',
			},
		},
	};
	// Backward-compatible flat map = S1 only
	content.curriculumByYear = {};
	for (const entry of s1Entries) {
		const obj = entry.toObject?.() ?? entry;
		content.curriculumByYear[obj.academicYear] = obj;
	}
	// Nested by level for S1/S2 switcher
	content.curriculumByLevel = { s1: {}, s2: {} } as Record<
		string,
		Record<number, any>
	>;
	for (const entry of entries) {
		const obj = entry.toObject?.() ?? entry;
		const level = normalizeCurriculumLevel(obj.level);
		content.curriculumByLevel[level][obj.academicYear] = {
			...obj,
			level,
		};
	}
	// Ensure student hub defaults for public page (guides/portals) without requiring sync
	try {
		const { buildDefaultStudentHub } = await import('../shared/prodi-student-hub');
		content.studentHub = buildDefaultStudentHub(content.studentHub || {});
	} catch {
		/* ignore */
	}
	const { fixProdiLinks } = await import('../shared/prodi-link-fix');
	return fixProdiLinks(content);
}

async function updateProdiContent(data: any): Promise<any> {
	const doc = await getProdiContent();
	if (data.autoSyncEnabled !== undefined)
		doc.autoSyncEnabled = data.autoSyncEnabled;
	if (data.announcementSyncIntervalDays !== undefined) {
		const n = parseInt(String(data.announcementSyncIntervalDays), 10);
		doc.announcementSyncIntervalDays = Number.isFinite(n)
			? Math.min(30, Math.max(1, n))
			: 1;
	}
	if (data.content) {
		const hadTeachingLabs = Boolean((doc as any).content?.laboratories?.teaching?.length);
		for (const section of Object.keys(data.content)) {
			for (const field of Object.keys(data.content[section])) {
				// Dashboard mengirim semua isi sekaligus. Yang tidak diubah tidak dianggap suntingan manual,
				// supaya tetap diperbarui otomatis.
				const before = (doc as any).content?.[section]?.[field];
				if (JSON.stringify(before ?? null) === JSON.stringify(data.content[section][field] ?? null)) continue;
				(doc as any).content[section][field] = data.content[section][field];
				if (!doc.overrides) doc.overrides = {};
				if (!doc.overrides[section]) doc.overrides[section] = {};
				doc.overrides[section][field] = true;
			}
		}
		const teaching = data.content.laboratories?.teaching;
		if (Array.isArray(teaching)) {
			const cleared = teaching.length === 0 && hadTeachingLabs;
			if (cleared || doc.overrides?.laboratories) doc.overrides = { ...(doc.overrides ?? {}), laboratories: { ...(doc.overrides?.laboratories ?? {}), teachingCleared: cleared } };
		}
		doc.markModified('content');
		doc.markModified('overrides');
	}
	doc.lastManualSyncAt = new Date();
	return await doc.save();
}

async function applyAutoSyncData(
	crawledContent: any,
	options?: { forceFields?: string[]; keepStatus?: boolean },
): Promise<any> {
	const doc = await getProdiContent();
	const overrides = doc.overrides ?? {};
	const forceSet = new Set(options?.forceFields ?? []);

	for (const section of Object.keys(crawledContent)) {
		for (const field of Object.keys(crawledContent[section])) {
			const fullKey = `${section}.${field}`;
			const isOverridden = overrides[section]?.[field] === true;
			if (!isOverridden || forceSet.has(fullKey)) {
				if (!doc.content) (doc as any).content = {};
				if (!(doc as any).content[section]) (doc as any).content[section] = {};
				(doc as any).content[section][field] = crawledContent[section][field];
			}
		}
	}
	doc.markModified('content');
	doc.lastAutoSyncAt = new Date();
	// Sinkron harian tidak menghapus tanda gagal milik sinkron penuh
	if (!options?.keepStatus) {
		doc.syncStatus = 'idle';
		doc.lastSyncError = '';
	}
	return await doc.save();
}

async function setProdiSyncStatus(
	status: 'idle' | 'syncing' | 'error',
	error?: string,
): Promise<void> {
	const doc = await getProdiContent();
	doc.syncStatus = status;
	if (error !== undefined) doc.lastSyncError = error;
	await doc.save();
}

// ─── Curriculum By Year helpers ───

function resolveActiveCurriculumYear(entries: any[]): number {
	const nowYear = new Date().getFullYear();
	const years = (entries ?? [])
		.map((e: any) => e.academicYear as number)
		.filter((y: number) => Number.isFinite(y))
		.sort((a: number, b: number) => a - b);
	if (!years.length) return nowYear;
	const candidates = years.filter((y: number) => y <= nowYear);
	if (candidates.length > 0) return candidates[candidates.length - 1];
	return years[years.length - 1];
}

function resolveAcademicYearByDate(date: Date): number {
	const month = date.getMonth() + 1; // 1-12
	const year = date.getFullYear();
	// April (4) through December => current year; Jan–March => previous year
	return month >= 4 ? year : year - 1;
}

async function ensureCurriculumByYearMigrated(): Promise<void> {
	const doc = await getProdiContent();
	if (doc.curriculumByYear && doc.curriculumByYear.length > 0) return;

	const legacy = doc.content?.curriculum;
	if (!legacy) return;
	const hasSemesters = legacy.semesters && legacy.semesters.length > 0;
	const hasOptional =
		legacy.optionalSubjects && legacy.optionalSubjects.length > 0;
	if (!hasSemesters && !hasOptional) return;

	const entry = {
		academicYear: 2025,
		periodLabel: '2025-2029',
		graduateProfile: legacy.graduateProfile ?? [],
		knowledgeGroups: legacy.knowledgeGroups ?? [],
		structureSummary: legacy.structureSummary ?? '',
		semesters: legacy.semesters ?? [],
		optionalSubjects: legacy.optionalSubjects ?? [],
		subjectRpsResources: legacy.subjectRpsResources ?? [],
		guidebookUrl: legacy.guidebookUrl ?? '',
		curriculumUrl: legacy.curriculumUrl ?? '',
		officialUrl: legacy.officialUrl ?? '',
		source: 'sync' as const,
		updatedAt: new Date(),
	};
	doc.curriculumByYear = [entry];
	doc.markModified('curriculumByYear');
	await doc.save();
}

async function getProdiCurriculumYears(level: 's1' | 's2' = 's1'): Promise<number[]> {
	await ensureCurriculumByYearMigrated();
	const doc = await getProdiContent();
	const entries = entriesForLevel(doc.curriculumByYear ?? [], level);
	return entries
		.map((e: any) => e.academicYear as number)
		.sort((a: number, b: number) => b - a);
}

async function getProdiCurriculumByYear(
	year?: number,
	level: 's1' | 's2' = 's1',
): Promise<any> {
	await ensureCurriculumByYearMigrated();
	const doc = await getProdiContent();
	const entries = entriesForLevel(doc.curriculumByYear ?? [], level);
	if (!entries.length) {
		return level === 's1' ? doc.content?.curriculum ?? null : null;
	}

	if (year !== undefined) {
		const found = entries.find((e: any) => e.academicYear === year);
		return found ? (found.toObject?.() ?? found) : null;
	}
	const activeYear = resolveActiveCurriculumYear(entries);
	const found = entries.find((e: any) => e.academicYear === activeYear);
	if (found) return found.toObject?.() ?? found;
	const sorted = [...entries].sort(
		(a: any, b: any) => b.academicYear - a.academicYear,
	);
	return sorted[0]?.toObject?.() ?? sorted[0] ?? null;
}

async function upsertProdiCurriculumByYear(
	year: number,
	payload: any,
	options?: { overwrite?: boolean; level?: 's1' | 's2' },
): Promise<{
	action: 'created' | 'overwritten' | 'needs_confirm';
	year: number;
	level: 's1' | 's2';
}> {
	await ensureCurriculumByYearMigrated();
	const doc = await getProdiContent();
	if (!doc.curriculumByYear) doc.curriculumByYear = [];

	const level = normalizeCurriculumLevel(options?.level ?? payload?.level);
	const idx = (doc.curriculumByYear as any[]).findIndex(
		(e: any) =>
			e.academicYear === year &&
			normalizeCurriculumLevel(e.level) === level,
	);

	if (idx >= 0 && !options?.overwrite) {
		return { action: 'needs_confirm', year, level };
	}

	const defaultPeriod =
		level === 's2' ? `${year}-${year + 2}` : `${year}-${year + 4}`;
	const entry = {
		academicYear: year,
		level,
		periodLabel: payload.periodLabel ?? defaultPeriod,
		graduateProfile: payload.graduateProfile ?? [],
		knowledgeGroups: payload.knowledgeGroups ?? [],
		structureSummary: payload.structureSummary ?? '',
		semesters: payload.semesters ?? [],
		optionalSubjects: payload.optionalSubjects ?? [],
		subjectRpsResources: payload.subjectRpsResources ?? [],
		guidebookUrl: payload.guidebookUrl ?? '',
		curriculumUrl: payload.curriculumUrl ?? '',
		officialUrl: payload.officialUrl ?? '',
		source: payload.source ?? 'sync',
		updatedAt: new Date(),
	};

	if (idx >= 0) {
		(doc.curriculumByYear as any[])[idx] = entry;
	} else {
		(doc.curriculumByYear as any[]).push(entry);
	}

	doc.markModified('curriculumByYear');

	// Legacy content.curriculum tracks latest S1 only
	if (level === 's1') {
		const s1Years = entriesForLevel(doc.curriculumByYear as any[], 's1')
			.map((e: any) => e.academicYear as number)
			.sort((a: number, b: number) => b - a);
		const isLatestS1 = !s1Years.length || year === s1Years[0];
		if (isLatestS1) {
			if (!doc.content) (doc as any).content = {};
			if (!(doc as any).content.curriculum) (doc as any).content.curriculum = {};
			(doc as any).content.curriculum.semesters = entry.semesters;
			(doc as any).content.curriculum.optionalSubjects = entry.optionalSubjects;
			(doc as any).content.curriculum.subjectRpsResources =
				entry.subjectRpsResources;
			(doc as any).content.curriculum.graduateProfile = entry.graduateProfile;
			(doc as any).content.curriculum.knowledgeGroups = entry.knowledgeGroups;
			(doc as any).content.curriculum.structureSummary = entry.structureSummary;
			(doc as any).content.curriculum.periodLabel = entry.periodLabel;
			(doc as any).content.curriculum.guidebookUrl = entry.guidebookUrl;
			(doc as any).content.curriculum.curriculumUrl = entry.curriculumUrl;
			(doc as any).content.curriculum.officialUrl = entry.officialUrl;
			doc.markModified('content');
		}
	}

	await doc.save();
	return { action: idx >= 0 ? 'overwritten' : 'created', year, level };
}

// ─── Feedback CRUD ───

async function getAllFeedback(
	options?: PaginationOptions & {
		target?: string;
		type?: string;
		hasReply?: boolean;
	},
): Promise<any[]> {
	const filter: any = {};
	if (options?.target) filter.target = options.target;
	if (options?.type) filter.type = options.type;
	if (options?.hasReply === true) filter.reply = { $ne: null };
	if (options?.hasReply === false) filter.reply = null;
	const query = Feedback.find(filter).sort({ createdAt: -1 });
	return await applyPagination(query, options).lean();
}

async function getFeedbackById(id: string): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await Feedback.findById(objectId).lean();
}

async function getVisibleFeedbackCards(): Promise<any[]> {
	return await Feedback.find({ isVisibleCard: true })
		.sort({ createdAt: -1 })
		.limit(40)
		.lean();
}

async function createFeedback(data: any): Promise<any> {
	const doc = new Feedback(data);
	return await doc.save();
}

async function updateFeedback(id: string, data: any): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	data.updatedAt = new Date();
	return await Feedback.findByIdAndUpdate(
		objectId,
		{ $set: data },
		{ new: true },
	).lean();
}

async function deleteFeedback(id: string): Promise<void> {
	const objectId = toObjectId(id);
	if (!objectId) return;
	const doc: any = await Feedback.findById(objectId).lean();
	if (!doc) return;

	const cleanupUrls = new Set<string>();
	if (doc.media && Array.isArray(doc.media)) {
		for (const m of doc.media) {
			if (typeof m?.url === 'string' && m.url.trim())
				cleanupUrls.add(m.url.trim());
		}
	}

	const collectFromExtraFields = (value: unknown): void => {
		if (!value) return;
		if (typeof value === 'string') {
			const text = value.trim();
			if (
				text.startsWith('/uploads/') ||
				text.startsWith('/attached_assets/')
			) {
				cleanupUrls.add(text);
			}
			return;
		}
		if (Array.isArray(value)) {
			for (const item of value) collectFromExtraFields(item);
			return;
		}
		if (typeof value === 'object') {
			const record = value as Record<string, unknown>;
			if (typeof record.url === 'string' && record.url.trim()) {
				const url = record.url.trim();
				if (
					url.startsWith('/uploads/') ||
					url.startsWith('/attached_assets/')
				) {
					cleanupUrls.add(url);
				}
			}
			for (const nested of Object.values(record))
				collectFromExtraFields(nested);
		}
	};
	collectFromExtraFields(doc.extraFields);

	for (const url of Array.from(cleanupUrls)) {
		await deleteFile(url);
	}
	if (cleanupUrls.size > 0) {
		await FileUpload.deleteMany({ url: { $in: Array.from(cleanupUrls) } });
	}
	await Feedback.findByIdAndDelete(objectId);
}

async function toggleFeedbackVisibility(
	id: string,
	visible: boolean,
): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	return await Feedback.findByIdAndUpdate(
		objectId,
		{ $set: { isVisibleCard: visible } },
		{ new: true },
	).lean();
}

async function replyToFeedback(
	id: string,
	replyData: { adminId: string; adminName: string; message: string },
): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	const adminOid = toObjectId(replyData.adminId);
	return await Feedback.findByIdAndUpdate(
		objectId,
		{
			$set: {
				reply: {
					adminId: adminOid,
					adminName: replyData.adminName,
					message: replyData.message,
					repliedAt: new Date(),
				},
			},
		},
		{ new: true },
	).lean();
}

async function decideSuggestion(
	id: string,
	data: {
		status: 'accepted' | 'rejected';
		comment: string;
		decidedBy: string;
		deciderName: string;
	},
): Promise<any | null> {
	const objectId = toObjectId(id);
	if (!objectId) return null;
	const adminOid = toObjectId(data.decidedBy);
	return await Feedback.findByIdAndUpdate(
		objectId,
		{
			$set: {
				suggestionStatus: data.status,
				suggestionDecisionComment: data.comment,
				suggestionDecidedBy: adminOid,
				suggestionDeciderName: data.deciderName,
				suggestionDecidedAt: new Date(),
			},
		},
		{ new: true },
	).lean();
}

async function getVisibleFeedbackCardsFiltered(
	typeFilter: string = 'all',
	typeFilterIds: string[] = [],
	limit = 40,
): Promise<any[]> {
	const filter: any = { isVisibleCard: true };
	if (typeFilterIds.length > 0) {
		filter.type = { $in: typeFilterIds };
	} else if (typeFilter !== 'all') {
		filter.type = typeFilter;
	}
	const safeLimit = Math.min(100, Math.max(1, limit || 40));
	return await Feedback.find(filter).sort({ createdAt: -1 }).limit(safeLimit).lean();
}

async function getFeedbackCount(filter?: {
	target?: string;
	type?: string;
}): Promise<number> {
	const q: any = {};
	if (filter?.target) q.target = filter.target;
	if (filter?.type) q.type = filter.type;
	return await Feedback.countDocuments(q);
}

async function getFeedbackRatingAverages(): Promise<
	Record<string, number> & { count: number }
> {
	const result = await Feedback.aggregate([
		{ $match: { ratings: { $exists: true, $ne: null } } },
		{ $project: { ratingsArr: { $objectToArray: '$ratings' } } },
		{ $unwind: '$ratingsArr' },
		{ $match: { 'ratingsArr.v': { $gt: 0 } } },
		{
			$group: {
				_id: '$ratingsArr.k',
				avg: { $avg: '$ratingsArr.v' },
				count: { $sum: 1 },
			},
		},
	]);
	const totalResult = await Feedback.aggregate([
		{ $match: { ratings: { $exists: true, $ne: null } } },
		{
			$project: {
				hasRating: {
					$gt: [
						{
							$size: {
								$filter: {
									input: { $objectToArray: '$ratings' },
									cond: { $gt: ['$$this.v', 0] },
								},
							},
						},
						0,
					],
				},
			},
		},
		{ $match: { hasRating: true } },
		{ $count: 'count' },
	]);
	const out: Record<string, number> & { count: number } = {
		count: totalResult[0]?.count || 0,
	};
	for (const r of result) out[r._id] = r.avg || 0;
	return out;
}

// Define PostgreSQL-specific storage functions
const baseStorage = {
	// User functions
	getAllUsers,
	getUserById,
	getUserByUsername,
	getUserByUsernameOrEmail,
	getUserByEmail,
	getUniqueUserByEmail,
	createUser,
	updateUser,
	deleteUser,

	getAllBerita,
	getPublishedBerita,
	getBeritaByAuthorId,
	getBeritaById,
	getBeritaBySlug,
	createBerita,
	updateBerita,
	deleteBerita,
	getBeritaCount,

	// Library functions
	getAllLibraryItems,
	getPublishedLibraryItems,
	getLibraryItemsByAuthorId,
	getLibraryItemById,
	createLibraryItem,
	updateLibraryItem,
	deleteLibraryItem,
	getLibraryItemsCount,

	// Organization functions
	getOrganizationMembersByPeriod,
	getOrganizationPeriods,
	createOrganizationPeriod,
	deleteOrganizationPeriod,
	getOrganizationMemberById,
	createOrganizationMember,
	updateOrganizationMember,
	deleteOrganizationMember,
	deleteOrganizationMembersByPeriod,
	getOrganizationMembersCount,
	getOrganizationActiveMembersCount,
	getOrganizationAlumniMembersCount,

	// Position functions
	getPositionsByPeriod,
	getAllPositions,
	createPositionsForPeriod,
	deletePositionsForPeriod,
	copyPositionsFromPeriod,

	// Settings functions
	getSettings,
	updateSettings,
	resetSettings,

	// ProdiContent functions
	getProdiContent,
	getProdiContentPublic,
	restoreTeachingLabs,
	updateProdiContent,
	applyAutoSyncData,
	setProdiSyncStatus,
	resolveAcademicYearByDate,
	getProdiCurriculumYears,
	getProdiCurriculumByYear,
	upsertProdiCurriculumByYear,
	ensureCurriculumByYearMigrated,

	// EventYear functions
	getAllEventYears,
	getEventYearById,
	getActiveEventYear,
	createEventYear,
	updateEventYear,
	deleteEventYear,
	setActiveEventYear,
	toggleEventYearActive,

	// Event functions
	getEventsByYear,
	getEventsByYearId,
	getEventsByBeritaId,
	getPublishedEventsAllYears,
	getEventById,
	getEventWithChildren,
	getEventsForHome,
	createEvent,
	updateEvent,
	deleteEvent,
	getEventsCount,
	copyEventToBerita,
	copyBeritaToEvent,
	attachBeritaToEvent,
	detachBeritaFromEvent,

	// HomeImages functions
	getAllHomeImages,
	getActiveHomeImages,
	getHomeImagesByYear,
	createHomeImages,
	updateHomeImages,
	deleteHomeImages,
	setActiveHomeImages,
	copyHomeImages,
	updateHomeImageSlot,
	updateHomeImagePersonSlot,
	seedDefaultHomeImages,

	// Role and Permission functions
	getAllRoles,
	getRoleByName,
	createRole,
	updateRole,
	deleteRole,
	getAllPermissions,
	getPermissionByName,
	createPermission,
	updatePermission,
	deletePermission,
	getUserPermissions,
	getUserBasePermissions,
	getUserPermissionOverrides,
	updateUserPermissionOverrides,

	// Division functions
	getAllDivisions,
	copyDivisionsFromPeriod,
	deleteDivisionsForPeriod,
	getDivisionByName,
	getDivisionById,
	createDivision,
	updateDivision,
	updateDivisionOrders,
	deleteDivision,
	initializeDefaultDivisions,

	// Feedback functions
	getAllFeedback,
	getFeedbackById,
	getVisibleFeedbackCards,
	createFeedback,
	updateFeedback,
	deleteFeedback,
	toggleFeedbackVisibility,
	replyToFeedback,
	decideSuggestion,
	getVisibleFeedbackCardsFiltered,
	getFeedbackCount,
	getFeedbackRatingAverages,

	// Initialization functions
	initializeDefaultPermissions,
	initializeDefaultRoles,
};

// Role and Permission Management Functions
async function getAllRoles() {
	try {
		return await Role.find({ isActive: true }).sort({ level: 1 });
	} catch (error) {
		console.error('Error getting all roles:', error);
		throw error;
	}
}

async function getRoleByName(roleName: string) {
	try {
		return await Role.findOne({ name: roleName, isActive: true });
	} catch (error) {
		console.error('Error getting role by name:', error);
		throw error;
	}
}

async function createRole(roleData: any) {
	try {
		const role = new Role(roleData);
		return await role.save();
	} catch (error) {
		console.error('Error creating role:', error);
		throw error;
	}
}

async function updateRole(roleId: string, updateData: any) {
	try {
		// Check if roleId is a valid ObjectId, if not, treat it as name
		if (roleId.match(/^[0-9a-fA-F]{24}$/)) {
			// It's an ObjectId
			return await Role.findByIdAndUpdate(roleId, updateData, { new: true });
		} else {
			// It's a role name
			return await Role.findOneAndUpdate({ name: roleId }, updateData, {
				new: true,
			});
		}
	} catch (error) {
		console.error('Error updating role:', error);
		throw error;
	}
}

async function deleteRole(roleId: string) {
	try {
		return await Role.findByIdAndUpdate(
			roleId,
			{ isActive: false },
			{ new: true },
		);
	} catch (error) {
		console.error('Error deleting role:', error);
		throw error;
	}
}

async function getAllPermissions() {
	try {
		return await Permission.find({ isActive: true }).sort({
			category: 1,
			name: 1,
		});
	} catch (error) {
		console.error('Error getting all permissions:', error);
		throw error;
	}
}

async function getPermissionByName(permissionName: string) {
	try {
		return await Permission.findOne({ name: permissionName, isActive: true });
	} catch (error) {
		console.error('Error getting permission by name:', error);
		throw error;
	}
}

async function createPermission(permissionData: any) {
	try {
		const permission = new Permission(permissionData);
		return await permission.save();
	} catch (error) {
		console.error('Error creating permission:', error);
		throw error;
	}
}

async function updatePermission(permissionId: string, updateData: any) {
	try {
		return await Permission.findByIdAndUpdate(permissionId, updateData, {
			new: true,
		});
	} catch (error) {
		console.error('Error updating permission:', error);
		throw error;
	}
}

async function deletePermission(permissionId: string) {
	try {
		return await Permission.findByIdAndUpdate(
			permissionId,
			{ isActive: false },
			{ new: true },
		);
	} catch (error) {
		console.error('Error deleting permission:', error);
		throw error;
	}
}

async function getUserBasePermissions(userId: string): Promise<string[]> {
	try {
		const user = await User.findById(userId);
		if (!user) return [];
		const role = await getRoleByName(user.role);
		const base = role ? role.permissions : [];
		const extra = divisionPermissionGrants(user as any);
		return extra.length ? Array.from(new Set([...base, ...extra])) : base;
	} catch (error) {
		console.error('Error getting user base permissions:', error);
		throw error;
	}
}

async function getUserPermissionOverrides(
	userId: string,
): Promise<{ allow: string[]; deny: string[] }> {
	try {
		const user = (await User.findById(userId).lean()) as any;
		if (!user) return { allow: [], deny: [] };
		return {
			allow: user.permissionOverrides?.allow ?? [],
			deny: user.permissionOverrides?.deny ?? [],
		};
	} catch (error) {
		console.error('Error getting user permission overrides:', error);
		return { allow: [], deny: [] };
	}
}

async function getUserPermissions(userId: string): Promise<string[]> {
	try {
		const base = await getUserBasePermissions(userId);
		const overrides = await getUserPermissionOverrides(userId);
		const denySet = new Set(overrides.deny);
		const effectiveSet = new Set<string>();
		for (const p of base) {
			if (!denySet.has(p)) effectiveSet.add(p);
		}
		for (const p of overrides.allow) {
			if (!denySet.has(p)) effectiveSet.add(p);
		}
		return Array.from(effectiveSet);
	} catch (error) {
		console.error('Error getting user effective permissions:', error);
		throw error;
	}
}

async function updateUserPermissionOverrides(
	userId: string,
	overrides: { allow: string[]; deny: string[] },
) {
	try {
		return await User.findByIdAndUpdate(
			userId,
			{ $set: { permissionOverrides: overrides, updatedAt: new Date() } },
			{ new: true },
		);
	} catch (error) {
		console.error('Error updating user permission overrides:', error);
		throw error;
	}
}

// Division management functions — legacy tanpa period disamakan ke periode terbaru sekali
let _divisionsPeriodMigrated = false;
async function migrateLegacyDivisionPeriodsOnce() {
	if (_divisionsPeriodMigrated) return;
	try {
		const n = await Division.countDocuments({
			$or: [{ period: { $exists: false } }, { period: null }, { period: '' }],
		});
		if (n === 0) {
			_divisionsPeriodMigrated = true;
			return;
		}
		const periods = await getOrganizationPeriods();
		const fb = periods[0] || 'legacy';
		await Division.updateMany(
			{
				$or: [{ period: { $exists: false } }, { period: null }, { period: '' }],
			},
			{ $set: { period: fb } },
		);
		_divisionsPeriodMigrated = true;
	} catch (e) {
		console.warn('migrateLegacyDivisionPeriodsOnce:', e);
	}
}

let _divisionIndexesEnsured = false;
async function ensureDivisionIndexesOnce() {
	if (_divisionIndexesEnsured) return;
	try {
		const indexes = await Division.collection.indexes();
		const legacyNameUnique = indexes.find(
			(idx: any) =>
				idx?.name === 'name_1' && idx?.unique && idx?.key?.name === 1,
		);
		if (legacyNameUnique) {
			await Division.collection.dropIndex('name_1');
		}
		await Division.collection.createIndex(
			{ period: 1, name: 1 },
			{ unique: true, name: 'period_1_name_1' },
		);
		_divisionIndexesEnsured = true;
	} catch (e) {
		console.warn('ensureDivisionIndexesOnce:', e);
	}
}

async function getAllDivisions(period?: string) {
	try {
		await migrateLegacyDivisionPeriodsOnce();
		await ensureDivisionIndexesOnce();
		const q: Record<string, unknown> = { isActive: true };
		if (period) q.period = period;
		return await Division.find(q).sort({ sortOrder: 1, name: 1 });
	} catch (error) {
		console.error('Error getting all divisions:', error);
		throw error;
	}
}

async function copyDivisionsFromPeriod(
	sourcePeriod: string,
	targetPeriod: string,
) {
	await migrateLegacyDivisionPeriodsOnce();
	await ensureDivisionIndexesOnce();
	const sources = await Division.find({
		isActive: true,
		period: sourcePeriod,
	}).lean();
	const existing = await Division.find({
		isActive: true,
		period: targetPeriod,
	}).lean();
	const taken = new Set((existing as any[]).map((d) => d.name));
	for (const s of sources as any[]) {
		if (taken.has(s.name)) continue;
		const { _id, __v, ...rest } = s;
		await new Division({
			...rest,
			period: targetPeriod,
			createdAt: new Date(),
			updatedAt: new Date(),
		}).save();
		taken.add(s.name);
	}
}

async function deleteDivisionsForPeriod(period: string) {
	await Division.deleteMany({ period });
}

async function getDivisionByName(name: string) {
	try {
		return await Division.findOne({ name, isActive: true });
	} catch (error) {
		console.error('Error getting division by name:', error);
		throw error;
	}
}

async function getDivisionById(id: string) {
	try {
		return await Division.findById(id);
	} catch (error) {
		console.error('Error getting division by id:', error);
		throw error;
	}
}

async function createDivision(divisionData: any) {
	try {
		await ensureDivisionIndexesOnce();
		if (typeof divisionData.sortOrder !== 'number') {
			divisionData.sortOrder = Date.now();
		}
		const division = new Division(divisionData);
		return await division.save();
	} catch (error) {
		console.error('Error creating division:', error);
		throw error;
	}
}

async function updateDivision(id: string, updateData: any) {
	try {
		updateData.updatedAt = new Date();
		return await Division.findByIdAndUpdate(id, updateData, { new: true });
	} catch (error) {
		console.error('Error updating division:', error);
		throw error;
	}
}

async function updateDivisionOrders(
	period: string,
	orders: Array<{ id: string; sortOrder: number }>,
) {
	for (const item of orders) {
		await Division.updateOne(
			{ _id: item.id, period, isActive: true },
			{ $set: { sortOrder: item.sortOrder, updatedAt: new Date() } },
		);
	}
	return getAllDivisions(period);
}

async function deleteDivision(id: string) {
	try {
		const doc: any = await Division.findByIdAndUpdate(
			id,
			{ isActive: false },
			{ new: true },
		);
		if (!doc) return null;

		const slotName = doc.name as string | undefined;
		if (slotName) {
			try {
				const allYears: any[] = await HomeImages.find().lean();
				for (const hi of allYears) {
					const unsetFields: Record<string, 1> = {};
					const urlsToDelete: string[] = [];

					if (hi.banners && hi.banners[slotName]) {
						urlsToDelete.push(hi.banners[slotName]);
						unsetFields[`banners.${slotName}`] = 1;
					}
					if (hi.people && hi.people[slotName]) {
						urlsToDelete.push(hi.people[slotName]);
						unsetFields[`people.${slotName}`] = 1;
					}

					if (Object.keys(unsetFields).length > 0) {
						await HomeImages.updateOne(
							{ _id: hi._id },
							{ $unset: unsetFields },
						);
						for (const url of urlsToDelete) {
							try {
								await deleteFile(url);
							} catch {}
						}
					}
				}
			} catch (e) {
				console.warn('Division HomeImages cleanup error (non-fatal):', e);
			}
		}

		return doc;
	} catch (error) {
		console.error('Error deleting division:', error);
		throw error;
	}
}

// Initialize default permissions
async function initializeDefaultPermissions() {
	try {
		const defaultPermissions = [
			// Dashboard permissions
			{
				name: 'dashboard.view',
				displayName: 'View Dashboard',
				description: 'Akses ke halaman dashboard',
				category: 'dashboard',
			},
			{
				name: 'dashboard.activities',
				displayName: 'View Activities',
				description: 'Melihat aktivitas dashboard',
				category: 'dashboard',
			},
			{
				name: 'dashboard.stats',
				displayName: 'View Dashboard Statistics',
				description: 'Melihat statistik dashboard',
				category: 'dashboard',
			},

			// Overview stats permissions (granular per widget)
			{
				name: 'overview.visitor_graph',
				displayName: 'View Visitor Graph',
				description: 'Lihat graph pengunjung website',
				category: 'overview',
			},
			{
				name: 'overview.top_pages',
				displayName: 'View Top Pages',
				description: 'Lihat halaman paling populer',
				category: 'overview',
			},
			{
				name: 'overview.referrer_sources',
				displayName: 'View Referrer Sources',
				description: 'Lihat sumber traffic visitor',
				category: 'overview',
			},
			{
				name: 'overview.device_breakdown',
				displayName: 'View Device Breakdown',
				description: 'Lihat breakdown device visitor',
				category: 'overview',
			},
			{
				name: 'overview.geo_breakdown',
				displayName: 'View Geo Breakdown',
				description: 'Lihat breakdown negara visitor',
				category: 'overview',
			},
			{
				name: 'overview.realtime_visitors',
				displayName: 'View Real-time Visitors',
				description: 'Lihat visitor aktif real-time',
				category: 'overview',
			},
			{
				name: 'overview.heatmap',
				displayName: 'View Engagement Heatmap',
				description: 'Lihat heatmap engagement 24h x 7d',
				category: 'overview',
			},
			{
				name: 'overview.berita_leaderboard',
				displayName: 'View Berita Leaderboard',
				description: 'Lihat berita paling banyak dilihat',
				category: 'overview',
			},
			{
				name: 'overview.system_health',
				displayName: 'View System Health',
				description: 'Lihat status CPU, RAM, disk server',
				category: 'overview',
			},
			{
				name: 'overview.security_monitor',
				displayName: 'View Security Monitor',
				description: 'Lihat ancaman keamanan dan IP mencurigakan',
				category: 'overview',
			},
			{
				name: 'overview.login_attempts',
				displayName: 'View Login Attempts',
				description: 'Lihat percobaan login dan brute-force',
				category: 'overview',
			},
			{
				name: 'overview.storage_usage',
				displayName: 'View Storage Usage',
				description: 'Lihat penggunaan disk storage',
				category: 'overview',
			},
			{
				name: 'overview.process_monitor',
				displayName: 'View Process Monitor',
				description: 'Lihat daftar proses server (CPU, RAM, disk, socket) ala Task Manager — default hanya Owner',
				category: 'overview',
			},
		{
			name: 'overview.content_performance',
			displayName: 'View Content Performance',
			description: 'Lihat performa konten dan engagement',
			category: 'overview',
		},
		{
			name: 'overview.network_activity',
			displayName: 'View Network Activity',
			description: 'Lihat throughput jaringan I/O (RX/TX) real-time',
			category: 'overview',
		},
		{
			name: 'overview.storage_activity',
			displayName: 'View Storage Activity',
			description: 'Lihat perubahan file uploads & attached_assets (delta)',
			category: 'overview',
		},

			// User management permissions
			{
				name: 'users.view',
				displayName: 'View Users',
				description: 'Melihat daftar user',
				category: 'users',
			},
			{
				name: 'users.create',
				displayName: 'Create Users',
				description: 'Membuat user baru',
				category: 'users',
			},
			{
				name: 'users.edit',
				displayName: 'Edit Users',
				description: 'Mengedit data user',
				category: 'users',
			},
			{
				name: 'users.delete',
				displayName: 'Delete Users',
				description: 'Menghapus user',
				category: 'users',
			},
			{
				name: 'users.view_others',
				displayName: 'View Other Users',
				description: 'Melihat profil user lain',
				category: 'users',
			},
			{
				name: 'users.edit_password',
				displayName: 'Edit Password',
				description:
					'Mengubah password user lain (tanpa OTP, hanya untuk role di bawahnya)',
				category: 'users',
			},
			{
				name: 'users.edit_email',
				displayName: 'Edit Email',
				description:
					'Mengubah email user lain (tanpa OTP, hanya untuk role di bawahnya)',
				category: 'users',
			},

			// Role management permissions
			{
				name: 'roles.view',
				displayName: 'View Roles',
				description: 'Melihat daftar roles',
				category: 'roles',
			},
			{
				name: 'roles.create',
				displayName: 'Create Roles',
				description: 'Membuat role baru',
				category: 'roles',
			},
			{
				name: 'roles.edit',
				displayName: 'Edit Roles',
				description: 'Mengedit role',
				category: 'roles',
			},
			{
				name: 'roles.edit_other',
				displayName: 'Edit Role Overrides (Other Users)',
				description:
					'Mengedit permission overrides untuk user lain (tanpa mengubah user.role).',
				category: 'roles',
			},
			{
				name: 'roles.delete',
				displayName: 'Delete Roles',
				description: 'Menghapus role',
				category: 'roles',
			},
			{
				name: 'roles.assign',
				displayName: 'Assign Roles',
				description: 'Menetapkan role ke user',
				category: 'roles',
			},

			// Berita permissions
			{
				name: 'berita.view',
				displayName: 'View Berita',
				description: 'Melihat berita',
				category: 'berita',
			},
			{
				name: 'berita.create',
				displayName: 'Create Berita',
				description: 'Membuat berita baru',
				category: 'berita',
			},
			{
				name: 'berita.edit',
				displayName: 'Edit Berita',
				description: 'Mengedit berita',
				category: 'berita',
			},
			{
				name: 'berita.delete',
				displayName: 'Delete Berita',
				description: 'Menghapus berita',
				category: 'berita',
			},
			{
				name: 'berita.publish',
				displayName: 'Publish Berita',
				description: 'Mempublikasikan berita',
				category: 'berita',
			},
			{
				name: 'berita.view_others',
				displayName: 'View Others Berita',
				description: 'Melihat berita dari user lain',
				category: 'berita',
			},
			{
				name: 'berita.edit_others',
				displayName: 'Edit Others Berita',
				description: 'Mengedit berita dari user lain',
				category: 'berita',
			},
			{
				name: 'berita.delete_others',
				displayName: 'Delete Others Berita',
				description: 'Menghapus berita dari user lain',
				category: 'berita',
			},

			// Library permissions
			{
				name: 'library.view',
				displayName: 'View Library',
				description: 'Melihat library',
				category: 'library',
			},
			{
				name: 'library.create',
				displayName: 'Create Library Items',
				description: 'Membuat item library baru',
				category: 'library',
			},
			{
				name: 'library.edit',
				displayName: 'Edit Library Items',
				description: 'Mengedit item library',
				category: 'library',
			},
			{
				name: 'library.delete',
				displayName: 'Delete Library Items',
				description: 'Menghapus item library',
				category: 'library',
			},
			{
				name: 'library.view_others',
				displayName: 'View Others Library',
				description: 'Melihat library dari user lain',
				category: 'library',
			},
			{
				name: 'library.edit_others',
				displayName: 'Edit Others Library',
				description: 'Mengedit library dari user lain',
				category: 'library',
			},
			{
				name: 'library.delete_others',
				displayName: 'Delete Others Library',
				description: 'Menghapus library dari user lain',
				category: 'library',
			},

			// Organization permissions
			{
				name: 'organization.view',
				displayName: 'View Organization',
				description: 'Melihat struktur organisasi',
				category: 'organization',
			},
			{
				name: 'organization.edit',
				displayName: 'Edit Organization',
				description: 'Mengedit struktur organisasi',
				category: 'organization',
			},
			{
				name: 'organization.manage_periods',
				displayName: 'Manage Periods',
				description: 'Mengelola periode organisasi',
				category: 'organization',
			},
			{
				name: 'organization.manage_positions',
				displayName: 'Manage Positions',
				description: 'Mengelola posisi organisasi',
				category: 'organization',
			},
			{
				name: 'organization.manage_members',
				displayName: 'Manage Members',
				description: 'Mengelola anggota organisasi',
				category: 'organization',
			},

			// Division permissions
			{
				name: 'divisions.view',
				displayName: 'View Divisions',
				description: 'Melihat divisi',
				category: 'divisions',
			},
			{
				name: 'divisions.create',
				displayName: 'Create Divisions',
				description: 'Membuat divisi baru',
				category: 'divisions',
			},
			{
				name: 'divisions.edit',
				displayName: 'Edit Divisions',
				description: 'Mengedit divisi',
				category: 'divisions',
			},
			{
				name: 'divisions.delete',
				displayName: 'Delete Divisions',
				description: 'Menghapus divisi',
				category: 'divisions',
			},

			// Settings permissions
			{
				name: 'settings.view',
				displayName: 'View Settings',
				description: 'Melihat pengaturan',
				category: 'settings',
			},
			{
				name: 'settings.edit',
				displayName: 'Edit Settings',
				description: 'Mengedit pengaturan',
				category: 'settings',
			},

			// Animation settings permission
			{
				name: 'settings.animations',
				displayName: 'Manage Animation Settings',
				description:
					'Mengatur animasi pada halaman publik (mis. event auto-scroll)',
				category: 'settings',
			},

			// Home page configuration permissions
			{
				name: 'home_settings.view',
				displayName: 'View Home Settings',
				description: 'Melihat pengaturan tampilan halaman beranda',
				category: 'home_settings',
			},
			{
				name: 'home_settings.edit',
				displayName: 'Edit Home Settings',
				description:
					'Mengubah pengaturan tampilan halaman beranda (section & navbar)',
				category: 'home_settings',
			},

			{
				name: 'ilustrasi.edit',
				displayName: 'Kelola Ilustrasi',
				description: 'Mengatur semua ilustrasi halaman publik dan mengunggah gambarnya',
				category: 'ilustrasi',
			},

			{
				name: 'social_feed.view',
				displayName: 'View Social Feed Settings',
				description: 'Melihat konfigurasi feed YouTube/Instagram beranda',
				category: 'social_feed',
			},
			{
				name: 'social_feed.edit',
				displayName: 'Edit Social Feed Settings',
				description: 'Mengubah URL, jumlah item, dan toggle feed YT/IG beranda',
				category: 'social_feed',
			},
			{
				name: 'social_feed.sync',
				displayName: 'Sync Social Feed',
				description: 'Menjalankan sync scrape feed YouTube/Instagram',
				category: 'social_feed',
			},

			// Middleware management permissions (Owner only)
			{
				name: 'middleware.manage',
				displayName: 'Manage Middleware',
				description:
					'Mengatur pengaktifan/nonaktifkan middleware (API protection, DDOS, SQL injection)',
				category: 'system',
			},

			// Profil permissions
			{
				name: 'profil.view',
				displayName: 'View Profil',
				description: 'Melihat konten halaman profil',
				category: 'profil',
			},
			{
				name: 'profil.edit',
				displayName: 'Edit Profil',
				description: 'Mengedit konten halaman profil',
				category: 'profil',
			},

			// Kelembagaan permissions
			{
				name: 'kelembagaan.view',
				displayName: 'View Kelembagaan',
				description: 'Melihat konten kelembagaan',
				category: 'kelembagaan',
			},
			{
				name: 'kelembagaan.edit',
				displayName: 'Edit Kelembagaan',
				description: 'Mengedit konten kelembagaan',
				category: 'kelembagaan',
			},

			// Prodi permissions
			{
				name: 'prodi.view',
				displayName: 'View Prodi',
				description: 'Melihat konten halaman prodi',
				category: 'prodi',
			},
			{
				name: 'prodi.edit',
				displayName: 'Edit Prodi',
				description: 'Mengedit konten halaman prodi',
				category: 'prodi',
			},
			{
				name: 'prodi.sync',
				displayName: 'Sync Prodi',
				description:
					'Menjalankan sinkronisasi konten prodi dari sumber eksternal',
				category: 'prodi',
			},

			// Event permissions
			{
				name: 'events.view',
				displayName: 'View Events',
				description: 'Melihat daftar event',
				category: 'events',
			},
			{
				name: 'events.create',
				displayName: 'Create Events',
				description: 'Membuat event baru',
				category: 'events',
			},
			{
				name: 'events.edit',
				displayName: 'Edit Events',
				description: 'Mengedit event',
				category: 'events',
			},
			{
				name: 'events.delete',
				displayName: 'Delete Events',
				description: 'Menghapus event',
				category: 'events',
			},
			{
				name: 'events.publish',
				displayName: 'Publish Events',
				description: 'Mempublikasikan event',
				category: 'events',
			},
			{
				name: 'events.view_others',
				displayName: 'View Others Events',
				description: 'Melihat event dari user lain',
				category: 'events',
			},
			{
				name: 'events.edit_others',
				displayName: 'Edit Others Events',
				description: 'Mengedit event dari user lain',
				category: 'events',
			},
			{
				name: 'events.delete_others',
				displayName: 'Delete Others Events',
				description: 'Menghapus event dari user lain',
				category: 'events',
			},
			{
				name: 'events.years_admin',
				displayName: 'Manage Event Years',
				description:
					'Membuat/menghapus tahun event dan mengatur tahun yang tampil di Home',
				category: 'events',
			},

			// Comment moderation permissions
			{
				name: 'comments.manage',
				displayName: 'Manage Comments',
				description: 'Menghapus komentar publik di berita, event, dan galeri',
				category: 'comments',
			},

			// Feedback permissions
			{
				name: 'feedback.view',
				displayName: 'View Feedback',
				description: 'Melihat daftar saran/kritik di dashboard',
				category: 'feedback',
			},
			{
				name: 'feedback.manage',
				displayName: 'Manage Feedback',
				description:
					'Mengelola saran/kritik: edit, hapus, toggle tampil, dan membalas',
				category: 'feedback',
			},

			// Karya Mahasiswa TI
			{
				name: 'karya.view',
				displayName: 'View Karya Mahasiswa',
				description: 'Melihat antrean karya, akun mahasiswa, dan shortlink di dashboard',
				category: 'karya',
			},
			{
				name: 'karya.manage',
				displayName: 'Manage Karya Mahasiswa',
				description:
					'Review/suspend/hapus karya, suspend/blokir akun mahasiswa, buat akun, kelola shortlink & pengaturan review',
				category: 'karya',
			},

			// Toko / katalog
			{
				name: 'toko.view',
				displayName: 'View Toko',
				description: 'Melihat dashboard toko dan katalog (baca)',
				category: 'toko',
			},
			{
				name: 'toko.manage',
				displayName: 'Manage Toko',
				description: 'Mengelola pengaturan toko, produk, layout, dan sharing',
				category: 'toko',
			},
			{
				name: 'toko.customers.view',
				displayName: 'View Pelanggan Toko',
				description: 'Melihat daftar akun pembeli yang pernah memesan (email/HP disamarkan tanpa toko.customers.manage)',
				category: 'toko',
			},
			{
				name: 'toko.reviews.manage',
				displayName: 'Moderasi Ulasan Toko',
				description: 'Melihat, menyembunyikan, dan menghapus ulasan produk serta meninjau laporan ulasan',
				category: 'toko',
			},
			{
				name: 'toko.customers.manage',
				displayName: 'Manage Pelanggan Toko',
				description: 'Melihat data lengkap pembeli, blokir/buka blokir akun pembeli',
				category: 'toko',
			},

			// Registration permissions
			{
				name: 'registration.view',
				displayName: 'View Registration',
				description: 'Melihat daftar kode registrasi dan komunitas terdaftar',
				category: 'registration',
			},
			{
				name: 'registration.manage',
				displayName: 'Manage Registration',
				description:
					'Membuat, menghapus kode registrasi, dan mengelola komunitas terdaftar',
				category: 'registration',
			},
		];

		// Upsert: tambahkan permission yang belum ada (tidak hapus yang sudah ada)
		let addedCount = 0;
		let addedRolesEditOther = false;
		let addedIllustrations = false;
		for (const perm of defaultPermissions) {
			const exists = await Permission.findOne({ name: perm.name });
			if (!exists) {
				await Permission.create({ ...perm, isActive: true });
				addedCount++;
				if (perm.name === 'roles.edit_other') addedRolesEditOther = true;
				if (perm.name === 'ilustrasi.edit') addedIllustrations = true;
			}
		}
		if (addedCount > 0) {
			console.log(`✅ Added ${addedCount} new permissions`);
		} else {
			console.log('✅ All permissions already exist, skipping insert');
		}

		// Force update owner role with ALL permissions (including newly added ones)
		const allPermissionsInDb = await Permission.find({ isActive: true });
		const allPermissionNames = allPermissionsInDb.map((p: any) => p.name);
		await Role.updateOne(
			{ name: 'owner' },
			{
				permissions: allPermissionNames,
				updatedAt: new Date(),
			},
		);

		// Backward compatibility: kalau permission baru ditambahkan, role yang sudah punya
		// `roles.edit` perlu otomatis punya `roles.edit_other` agar bisa mengelola override.
		// (Ini hanya terjadi saat permission `roles.edit_other` baru saja dibuat pertama kali.)
		if (addedRolesEditOther) {
			await Role.updateMany(
				{ permissions: 'roles.edit' },
				{
					$addToSet: { permissions: 'roles.edit_other' },
					$set: { updatedAt: new Date() },
				},
			);
		} else {
			// Backward compatibility for environments where permission already exists,
			// but roles didn't get updated previously.
			const rolesWithEditOtherCount = await Role.countDocuments({
				permissions: 'roles.edit_other',
			});
			if (rolesWithEditOtherCount === 0) {
				await Role.updateMany(
					{ permissions: 'roles.edit' },
					{
						$addToSet: { permissions: 'roles.edit_other' },
						$set: { updatedAt: new Date() },
					},
				);
			}
		}

		// Ilustrasi: sekali saja saat izinnya baru ada, supaya pencabutan lewat Role Management tidak ditimpa.
		// Divisi Medinfo mendapatnya dari server/division-permissions.ts.
		if (addedIllustrations) {
			await Role.updateMany(
				{ $or: [{ name: { $in: ['admin', 'chair', 'vice_chair', 'medinfo'] } }, { permissions: 'home_settings.edit' }] },
				{ $addToSet: { permissions: 'ilustrasi.edit' }, $set: { updatedAt: new Date() } },
			);
		}

		// Social feed dikelola owner (otomatis semua), admin, ketua, wakil, dan Medinfo
		// (role `medinfo` + grant divisi di server/division-permissions.ts).
		await migrateSocialFeedRolesV2();
		await ensureStoreAdminRole();
		await Role.updateMany(
			{ name: { $in: ['admin', 'chair', 'vice_chair', 'medinfo'] } },
			{
				$addToSet: {
					permissions: {
						$each: ['social_feed.view', 'social_feed.edit', 'social_feed.sync'],
					},
				},
				$set: { updatedAt: new Date() },
			},
		);
		// Karya Mahasiswa TI: owner (otomatis semua), ketua, wakil, dan Medinfo (role + grant divisi)
		await Role.updateMany(
			{ name: { $in: ['chair', 'vice_chair', 'medinfo'] } },
			{
				$addToSet: { permissions: { $each: ['karya.view', 'karya.manage'] } },
				$set: { updatedAt: new Date() },
			},
		);
		console.log(
			`🔧 Updated owner role with ${allPermissionNames.length} permissions`,
		);

		// Cleanup: hapus permission content.* yang sudah tidak digunakan lagi
		try {
			const contentPermsCount = await Permission.countDocuments({
				name: { $regex: /^content\./ },
			});
			if (contentPermsCount > 0) {
				await Permission.deleteMany({ name: { $regex: /^content\./ } });
				await Role.updateMany(
					{ permissions: { $elemMatch: { $regex: /^content\./ } } },
					{
						$pull: { permissions: { $regex: /^content\./ } },
						$set: { updatedAt: new Date() },
					},
				);
				console.log('🧹 Cleaned up legacy content.* permissions from DB');
			}
		} catch (cleanupError) {
			console.warn(
				'Failed to cleanup legacy content.* permissions:',
				cleanupError,
			);
		}
	} catch (error) {
		console.error('Error initializing default permissions:', error);
	}

	// ── Backfill overview.* permissions to eligible roles ──
	// (run even if initializeDefaultPermissions early-returned; roles already exist)
	try {
	const ALL_OVERVIEW_PERMS = [
		'overview.visitor_graph', 'overview.top_pages',
		'overview.referrer_sources', 'overview.device_breakdown',
		'overview.geo_breakdown', 'overview.realtime_visitors',
		'overview.heatmap', 'overview.berita_leaderboard',
		'overview.system_health', 'overview.security_monitor',
		'overview.login_attempts', 'overview.storage_usage',
		'overview.content_performance',
		'overview.network_activity', 'overview.storage_activity',
	];

	const overviewPermsByRole: Record<string, string[]> = {
		// admin & medinfo: full access to all overview.* (medinfo owns content/engagement side)
		admin: [...ALL_OVERVIEW_PERMS],
		medinfo: [...ALL_OVERVIEW_PERMS],
		// chair & vice_chair: full ops view (no storage_activity detail)
		chair: [
			'overview.visitor_graph', 'overview.top_pages',
			'overview.referrer_sources', 'overview.device_breakdown',
			'overview.geo_breakdown', 'overview.realtime_visitors',
			'overview.heatmap', 'overview.berita_leaderboard',
			'overview.system_health', 'overview.security_monitor',
			'overview.login_attempts', 'overview.storage_usage',
			'overview.content_performance',
			'overview.network_activity',
		],
		vice_chair: [
			'overview.visitor_graph', 'overview.top_pages',
			'overview.referrer_sources', 'overview.device_breakdown',
			'overview.geo_breakdown', 'overview.realtime_visitors',
			'overview.heatmap', 'overview.berita_leaderboard',
			'overview.system_health', 'overview.security_monitor',
			'overview.login_attempts', 'overview.storage_usage',
			'overview.content_performance',
			'overview.network_activity',
		],
		// bph: content + engagement (no infra/security)
		bph: [
			'overview.visitor_graph', 'overview.top_pages',
			'overview.referrer_sources', 'overview.device_breakdown',
			'overview.geo_breakdown', 'overview.realtime_visitors',
			'overview.heatmap', 'overview.berita_leaderboard',
			'overview.content_performance',
		],
		// public_relation: same as bph (content engagement view)
		public_relation: [
			'overview.visitor_graph', 'overview.top_pages',
			'overview.referrer_sources', 'overview.device_breakdown',
			'overview.geo_breakdown', 'overview.realtime_visitors',
			'overview.heatmap', 'overview.berita_leaderboard',
			'overview.content_performance',
		],
		// division_head: minimal (visitor + leaderboard)
		division_head: [
			'overview.visitor_graph', 'overview.top_pages',
			'overview.realtime_visitors', 'overview.berita_leaderboard',
		],
		// staff_default: minimal
		staff_default: [
			'overview.visitor_graph', 'overview.top_pages',
			'overview.realtime_visitors', 'overview.berita_leaderboard',
		],
	};

	for (const [roleName, perms] of Object.entries(overviewPermsByRole)) {
		await Role.updateMany(
			{ name: roleName },
			{ $addToSet: { permissions: { $each: perms } } },
		);
		// Remove legacy overview perms that the role should no longer have
		// (so the rework is reflected, not just additive)
		const toRemove = ALL_OVERVIEW_PERMS.filter((p) => !perms.includes(p));
		if (toRemove.length > 0) {
			await Role.updateMany(
				{ name: roleName },
				{ $pull: { permissions: { $in: toRemove } } },
			);
		}
	}
	console.log('✅ Backfilled + reconciled overview permissions to eligible roles');
} catch (e) {
		console.error('Error backfilling overview permissions:', e);
	}
}

/**
 * Migrasi sekali jalan (4.25.0): akses social feed hanya owner, admin, ketua, wakil, Medinfo.
 * - cabut social_feed.* dari `bph` & `division_head` (sebelumnya di-backfill tiap startup)
 * - buat role `medinfo` bila belum ada (salinan izin division_head + social_feed.*)
 * Penanda di Settings.appliedMigrations agar pemberian manual owner setelahnya tidak ditimpa.
 */
/**
 * Role preset "Admin Toko" (sekali dibuat; owner bebas mengubah/menghapus izinnya lewat Role Management).
 * Kelola toko & pesanan + lihat pelanggan, tanpa akses Berita/User/Settings.
 */
const STORE_ADMIN_ROLE_MIGRATION = 'store-admin-role-v1';
async function ensureStoreAdminRole() {
	try {
		const settings: any = await Settings.findOne().select('appliedMigrations').lean();
		if (!settings || (settings.appliedMigrations || []).includes(STORE_ADMIN_ROLE_MIGRATION)) return;
		const exists = await Role.findOne({ name: 'admin_toko' }).lean();
		if (!exists) {
			const owner: any = await Role.findOne({ name: 'owner' }).lean();
			const creator: any = owner?.createdBy ? { _id: owner.createdBy } : await User.findOne({ role: 'owner' }).select('_id').lean();
			if (!creator?._id) return; // belum ada owner → coba lagi saat start berikutnya
			await Role.create({
				name: 'admin_toko',
				displayName: 'Admin Toko',
				description: 'Kelola Encoder Store: produk, pesanan, pembayaran, dan lihat pelanggan (tanpa akses konten/user).',
				level: 7,
				permissions: ['dashboard.view', 'toko.view', 'toko.manage', 'toko.customers.view'],
				isActive: true,
				createdBy: creator._id,
			});
			console.log('✅ Created role admin_toko (preset)');
		}
		await Settings.updateOne({ _id: settings._id }, { $addToSet: { appliedMigrations: STORE_ADMIN_ROLE_MIGRATION } });
	} catch (error) {
		console.error('Migration store-admin-role-v1 failed:', error);
	}
}

const SOCIAL_FEED_ROLES_MIGRATION = 'social-feed-roles-v2';
async function migrateSocialFeedRolesV2() {
	try {
		const settings: any = await Settings.findOne().select('appliedMigrations').lean();
		if (!settings) return;
		const applied: string[] = Array.isArray(settings.appliedMigrations) ? settings.appliedMigrations : [];
		if (applied.includes(SOCIAL_FEED_ROLES_MIGRATION)) return;

		await Role.updateMany(
			{ name: { $in: ['bph', 'division_head'] } },
			{ $pull: { permissions: { $in: [...SOCIAL_FEED_PERMISSIONS] } }, $set: { updatedAt: new Date() } },
		);

		const existingMedinfo = await Role.findOne({ name: 'medinfo' }).lean();
		if (!existingMedinfo) {
			const template: any = await Role.findOne({ name: 'division_head' }).lean();
			if (template?.createdBy) {
				await Role.create({
					name: 'medinfo',
					displayName: 'Medinfo',
					description: 'Divisi Media dan Informasi — konten + kelola media sosial',
					level: template.level ?? 6,
					permissions: Array.from(
						new Set([
							...((template.permissions as string[]) || []).filter((p) => !p.startsWith('social_feed.')),
							...SOCIAL_FEED_PERMISSIONS,
						]),
					),
					isActive: true,
					createdBy: template.createdBy,
				});
				console.log('✅ Created role medinfo (social feed manager)');
			}
		}

		await Settings.updateOne({ _id: settings._id }, { $addToSet: { appliedMigrations: SOCIAL_FEED_ROLES_MIGRATION } });
		console.log(`🔧 Migration ${SOCIAL_FEED_ROLES_MIGRATION} applied`);
	} catch (error) {
		console.error('Migration social-feed-roles-v2 failed:', error);
	}
}

// Initialize default roles
async function initializeDefaultRoles() {
	try {
		const existingRoles = await Role.countDocuments();
		if (existingRoles > 0) {
			return;
		}

		// Role schema mewajibkan createdBy, jadi ambil kandidat user pertama yang valid.
		const creator = (await User.findOne({ _id: { $exists: true } })
			.select('_id role createdAt')
			.sort({ createdAt: 1 })
			.lean()) as any;
		const creatorObjectId = creator?._id
			? new odm.Types.ObjectId(String(creator._id))
			: null;
		if (!creatorObjectId) {
			console.warn(
				'⚠️ Skip initialize default roles: belum ada user untuk field createdBy.',
			);
			return;
		}

		// Get all permissions for owner role
		const allPermissions = await Permission.find({ isActive: true });
		const allPermissionNames = allPermissions.map((p) => p.name);

		const defaultRoles = [
			{
				name: 'owner',
				displayName: 'Owner',
				description: 'System owner with full access',
				level: 1,
				permissions: allPermissionNames, // All permissions
				isActive: true,
				createdBy: creatorObjectId,
			},
			{
				name: 'admin',
				displayName: 'Administrator',
				description: 'System administrator with most access',
				level: 2,
				permissions: allPermissionNames.filter(
					(p) =>
						!p.includes('roles.delete') &&
						!p.includes('users.delete') &&
						!p.includes('settings.edit') &&
						p !== 'overview.process_monitor',
				),
				isActive: true,
				createdBy: creatorObjectId,
			},
			{
				name: 'chair',
				displayName: 'Chair',
				description: 'Chairperson with management access',
				level: 3,
				permissions: [
					'dashboard.view',
					'ilustrasi.edit',
					'dashboard.activities',
					'dashboard.stats',
					'users.view',
					'users.view_others',
					'berita.view',
					'berita.create',
					'berita.edit',
					'berita.publish',
					'berita.view_others',
					'library.view',
					'library.create',
					'library.edit',
					'library.view_others',
					'organization.view',
					'organization.edit',
					'organization.manage_periods',
					'organization.manage_positions',
					'organization.manage_members',
					'divisions.view',
					'divisions.edit',
					'settings.view',
					'profil.view',
					'profil.edit',
					'kelembagaan.view',
					'kelembagaan.edit',
					'prodi.view',
					'prodi.edit',
					'prodi.sync',
					'events.view',
					'events.create',
					'events.edit',
					'events.delete',
					'events.publish',
					'events.view_others',
					'events.edit_others',
					'events.delete_others',
					'social_feed.view',
					'social_feed.edit',
					'social_feed.sync',
				],
				isActive: true,
				createdBy: creatorObjectId,
			},
			{
				name: 'vice_chair',
				displayName: 'Vice Chair',
				description: 'Vice chairperson with limited management access',
				level: 4,
				permissions: [
					'dashboard.view',
					'ilustrasi.edit',
					'dashboard.activities',
					'dashboard.stats',
					'users.view',
					'users.view_others',
					'berita.view',
					'berita.create',
					'berita.edit',
					'berita.view_others',
					'library.view',
					'library.create',
					'library.edit',
					'library.view_others',
					'organization.view',
					'divisions.view',
					'settings.view',
					'profil.view',
					'kelembagaan.view',
					'prodi.view',
					'events.view',
					'events.create',
					'events.edit',
					'events.publish',
					'events.view_others',
					'events.edit_others',
					'events.delete_others',
					'social_feed.view',
					'social_feed.edit',
					'social_feed.sync',
				],
				isActive: true,
				createdBy: creatorObjectId,
			},
			{
				name: 'bph',
				displayName: 'BPH',
				description: 'Badan Pengurus Harian',
				level: 5,
				permissions: [
					'dashboard.view',
					'dashboard.activities',
					'dashboard.stats',
					'users.view',
					'users.view_others',
					'berita.view',
					'berita.create',
					'berita.edit',
					'berita.view_others',
					'library.view',
					'library.create',
					'library.edit',
					'library.view_others',
					'organization.view',
					'divisions.view',
					'settings.view',
					'profil.view',
					'kelembagaan.view',
					'prodi.view',
					'events.view',
					'events.create',
					'events.edit',
					'events.publish',
					'events.view_others',
					'events.edit_others',
					'events.delete_others',
				],
				isActive: true,
				createdBy: creatorObjectId,
			},
			{
				name: 'division_head',
				displayName: 'Division Head',
				description: 'Division head with basic access',
				level: 6,
				permissions: [
					'dashboard.view',
					'dashboard.activities',
					'dashboard.stats',
					'users.view_others',
					'berita.view',
					'berita.create',
					'berita.edit',
					'berita.view_others',
					'library.view',
					'library.create',
					'library.edit',
					'library.view_others',
					'organization.view',
					'divisions.view',
					'settings.view',
					'profil.view',
					'kelembagaan.view',
					'prodi.view',
					'events.view',
					'events.create',
					'events.edit',
					'events.publish',
					'events.view_others',
					'events.edit_others',
					'events.delete_others',
				],
				isActive: true,
				createdBy: creatorObjectId,
			},
		];

		await Role.insertMany(defaultRoles);
		console.log(`✅ Initialized ${defaultRoles.length} default roles`);
		// overview.* role subsets di-backfill di initializeDefaultPermissions()
		// (jalan tiap startup, termasuk DB yang roles-nya sudah ada).
	} catch (error) {
		console.error('Error initializing default roles:', error);
	}
}

// Initialize default divisions
async function initializeDefaultDivisions() {
	try {
		const existingDivisions = await Division.countDocuments();
		if (existingDivisions > 0) {
			return;
		}

		const periods = await getOrganizationPeriods();
		const periodLabel = periods[0] || 'legacy';

		const defaultDivisions = [
			{
				name: 'bph',
				period: periodLabel,
				displayName: 'BPH',
				description: 'Badan Pengurus Harian - Sekretaris dan Bendahara',
				positions: [
					'Sekretaris Himpunan',
					'Sekretaris Himpunan 1',
					'Sekretaris Himpunan 2',
					'Bendahara Himpunan 1',
					'Bendahara Himpunan 2',
				],
				color: '#8B5CF6',
				logo: '',
				isActive: true,
			},
			{
				name: 'senor',
				period: periodLabel,
				displayName: 'Senor',
				description: 'Divisi Seni dan Olahraga',
				positions: ['Ketua Divisi Senor', 'Anggota Divisi Senor'],
				color: '#F59E0B',
				logo: '',
				isActive: true,
			},
			{
				name: 'public_relation',
				period: periodLabel,
				displayName: 'Public Relation',
				description: 'Divisi Hubungan Masyarakat',
				positions: [
					'Ketua Divisi Public Relation',
					'Anggota Divisi Public Relation',
				],
				color: '#8B5CF6',
				logo: '',
				isActive: true,
			},
			{
				name: 'religius',
				period: periodLabel,
				displayName: 'Religius',
				description: 'Divisi Keagamaan dan Spiritual',
				positions: ['Ketua Divisi Religius', 'Anggota Divisi Religius'],
				color: '#10B981',
				logo: '',
				isActive: true,
			},
			{
				name: 'technopreneurship',
				period: periodLabel,
				displayName: 'Technopreneurship',
				description: 'Divisi Teknologi dan Kewirausahaan',
				positions: [
					'Ketua Divisi Technopreneurship',
					'Anggota Divisi Technopreneurship',
				],
				color: '#3B82F6',
				logo: '',
				isActive: true,
			},
			{
				name: 'medinfo',
				period: periodLabel,
				displayName: 'Medinfo',
				description: 'Divisi Media dan Informasi',
				positions: ['Ketua Divisi Medinfo', 'Anggota Divisi Medinfo'],
				color: '#06B6D4',
				logo: '',
				isActive: true,
			},
			{
				name: 'intelektual',
				period: periodLabel,
				displayName: 'Intelektual',
				description: 'Divisi Akademik dan Penelitian',
				positions: ['Ketua Divisi Intelektual', 'Anggota Divisi Intelektual'],
				color: '#6B7280',
				logo: '',
				isActive: true,
			},
		];

		await Division.insertMany(defaultDivisions);
		console.log('✅ Initialized default divisions');
	} catch (error) {
		console.error('Error initializing default divisions:', error);
	}
}

// ── Community CRUD (main DB) ──
async function getAllCommunities() {
	return Community.find().sort({ createdAt: -1 }).lean();
}
async function getActiveCommunities() {
	return Community.find({ status: 'active' }).sort({ name: 1 }).lean();
}
async function getCommunityBySlug(slug: string) {
	return Community.findOne({ slug }).lean();
}
async function getCommunityById(id: string) {
	const oid = toObjectId(id);
	if (!oid) return null;
	return Community.findById(oid).lean();
}
async function createCommunity(data: any) {
	data.createdAt = new Date();
	data.updatedAt = new Date();
	return new Community(data).save();
}
async function updateCommunity(id: string, data: any) {
	data.updatedAt = new Date();
	const oid = toObjectId(id);
	if (!oid) return null;
	return Community.findByIdAndUpdate(oid, { $set: data }, { new: true }).lean();
}
async function deleteCommunity(id: string) {
	const oid = toObjectId(id);
	if (!oid) return;
	await Community.findByIdAndDelete(oid);
}
async function getCommunitiesCount() {
	return Community.countDocuments({ status: 'active' });
}

async function getAllCommunitiesWithRegistrationMeta() {
	return Community.find()
		.sort({ createdAt: -1 })
		.populate({
			path: 'registrationCodeId',
			select:
				'code createdByName createdAt expiresAt maxUses currentUses status note type',
		})
		.lean();
}

// ── Registration Code CRUD (main DB) ──
function generateRandomRegistrationCodeString() {
	return Array.from({ length: 4 }, () =>
		Math.random().toString(36).substring(2, 6).toUpperCase(),
	).join('-');
}

async function generateUniqueRegistrationCode(): Promise<string> {
	for (let i = 0; i < 50; i++) {
		const c = generateRandomRegistrationCodeString();
		const exists = await RegistrationCode.findOne({ code: c }).lean();
		if (!exists) return c;
	}
	throw new Error('Gagal membuat kode unik, coba lagi');
}

function normalizeRegistrationCode(raw: string) {
	return raw.trim().replace(/\s+/g, '').toUpperCase();
}

const REGISTRATION_CODE_FORMAT =
	/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

function assertValidRegistrationCodeFormat(code: string) {
	if (!REGISTRATION_CODE_FORMAT.test(code)) {
		throw new Error(
			'Format kode harus XXXX-XXXX-XXXX-XXXX (huruf atau angka per segmen)',
		);
	}
}

function recomputeRegistrationCodeStatus(doc: {
	status: string;
	expiresAt: Date;
	currentUses: number;
	maxUses: number;
}): 'active' | 'used' | 'expired' | 'revoked' {
	if (doc.status === 'revoked') return 'revoked';
	if (new Date(doc.expiresAt).getTime() <= Date.now()) return 'expired';
	if (doc.currentUses >= doc.maxUses) return 'used';
	return 'active';
}

async function patchRegistrationCode(
	id: string,
	body: {
		code?: string;
		regenerateCode?: boolean;
		maxUsesIncrement?: number;
		extendHours?: number;
		note?: string;
	},
) {
	const existing = await getRegistrationCodeById(id);
	if (!existing) return null;
	if ((existing as any).status === 'revoked') {
		throw new Error('Kode sudah direvoke dan tidak bisa diubah');
	}

	const updates: Record<string, unknown> = {};

	if (body.regenerateCode) {
		updates.code = await generateUniqueRegistrationCode();
	} else if (body.code !== undefined && String(body.code).trim() !== '') {
		const normalized = normalizeRegistrationCode(body.code);
		assertValidRegistrationCodeFormat(normalized);
		if (normalized !== (existing as any).code) {
			const clash = await getRegistrationCodeByCode(normalized);
			if (
				clash &&
				String((clash as any)._id) !== String((existing as any)._id)
			) {
				throw new Error('Kode sudah dipakai');
			}
			updates.code = normalized;
		}
	}

	let nextMaxUses = (existing as any).maxUses;
	if (body.maxUsesIncrement !== undefined) {
		const inc = parseInt(String(body.maxUsesIncrement), 10);
		if (!Number.isFinite(inc) || inc < 0) {
			throw new Error('Penambahan max pemakaian tidak valid');
		}
		nextMaxUses = (existing as any).maxUses + inc;
		if (nextMaxUses < (existing as any).currentUses) {
			throw new Error(
				'Max pemakaian tidak boleh kurang dari jumlah yang sudah terpakai',
			);
		}
		updates.maxUses = nextMaxUses;
	}

	let nextExpires = new Date((existing as any).expiresAt);
	if (body.extendHours !== undefined) {
		const h = Number(body.extendHours);
		if (!Number.isFinite(h) || h <= 0) {
			throw new Error('Extend jam tidak valid');
		}
		const base = Math.max(nextExpires.getTime(), Date.now());
		nextExpires = new Date(base + h * 60 * 60 * 1000);
		updates.expiresAt = nextExpires;
	}

	if (body.note !== undefined) {
		updates.note = String(body.note);
	}

	if (Object.keys(updates).length === 0) {
		return existing;
	}

	const merged = {
		...existing,
		...updates,
		expiresAt: new Date(
			(updates.expiresAt as Date) ?? (existing as any).expiresAt,
		),
		maxUses: Number(updates.maxUses ?? (existing as any).maxUses),
		currentUses: (existing as any).currentUses,
		status: (existing as any).status,
	};
	updates.status = recomputeRegistrationCodeStatus(merged as any);

	return updateRegistrationCode(id, updates as any);
}

async function getAllRegistrationCodes() {
	return RegistrationCode.find().sort({ createdAt: -1 }).lean();
}
async function getRegistrationCodeByCode(code: string) {
	return RegistrationCode.findOne({ code }).lean();
}
async function getRegistrationCodeById(id: string) {
	const oid = toObjectId(id);
	if (!oid) return null;
	return RegistrationCode.findById(oid).lean();
}
async function createRegistrationCode(data: any) {
	data.createdAt = new Date();
	data.updatedAt = new Date();
	return new RegistrationCode(data).save();
}
async function updateRegistrationCode(id: string, data: any) {
	data.updatedAt = new Date();
	const oid = toObjectId(id);
	if (!oid) return null;
	return RegistrationCode.findByIdAndUpdate(
		oid,
		{ $set: data },
		{ new: true },
	).lean();
}
async function deleteRegistrationCode(id: string) {
	const oid = toObjectId(id);
	if (!oid) return;
	await RegistrationCode.findByIdAndDelete(oid);
}
async function redeemRegistrationCode(
	code: string,
	communityId: string,
	communityName: string,
	ownerEmail: string,
) {
	const regCode = await RegistrationCode.findOne({ code, status: 'active' });
	if (!regCode) return null;
	if (regCode.expiresAt < new Date()) {
		regCode.status = 'expired';
		await regCode.save();
		return null;
	}
	if (regCode.currentUses >= regCode.maxUses) {
		regCode.status = 'used';
		await regCode.save();
		return null;
	}
	regCode.currentUses += 1;
	(regCode as any).usedBy.push({
		communityId,
		communityName,
		usedAt: new Date(),
		ownerEmail,
	});
	if (regCode.currentUses >= regCode.maxUses) regCode.status = 'used';
	regCode.updatedAt = new Date();
	await regCode.save();
	return regCode.toObject();
}

const communityOps = {
	getAllCommunities,
	getAllCommunitiesWithRegistrationMeta,
	getActiveCommunities,
	getCommunityBySlug,
	getCommunityById,
	createCommunity,
	updateCommunity,
	deleteCommunity,
	getCommunitiesCount,
	getAllRegistrationCodes,
	getRegistrationCodeByCode,
	getRegistrationCodeById,
	createRegistrationCode,
	updateRegistrationCode,
	deleteRegistrationCode,
	redeemRegistrationCode,
	patchRegistrationCode,
	generateUniqueRegistrationCode,
	generateRandomRegistrationCodeString,
	normalizeRegistrationCode,
	assertValidRegistrationCodeFormat,
};

// Export PostgreSQL storage directly (no more PostgreSQL fallback)
export const mainStorage = { ...baseStorage, ...communityOps };
