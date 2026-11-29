import { getPublisherDisplayName } from '../user-display';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Isi `authors` dan `authorsDisplay` untuk semua event beserta anaknya dengan
 * dua query saja (PostSharing sekali, User sekali), bukan per event.
 *
 * Urutan penulis: penulis asli lebih dulu, lalu pemilik bersama yang disetujui
 * mengikuti urutan hasil query User; tanpa duplikat dan tanpa "Unknown".
 * Galat query tidak dilempar. `models` harus berasal dari konteks tenant.
 */
export async function enrichEventTreesWithAuthors(
	roots: any[],
	models: { User: any; PostSharing: any },
): Promise<void> {
	const nodes: any[] = [];
	const collect = (item: any) => {
		if (!item) return;
		nodes.push(item);
		if (Array.isArray(item.children)) item.children.forEach(collect);
	};
	roots.forEach(collect);
	if (nodes.length === 0) return;

	const nodeId = (n: any) => String(n._id || n.id);
	const creatorId = (n: any) => (n.createdBy ? String(n.createdBy) : '');

	const targetsByEvent = new Map<string, Set<string>>();
	const eventIds = Array.from(new Set(nodes.map(nodeId))).filter((id) =>
		OBJECT_ID.test(id),
	);
	if (eventIds.length > 0) {
		try {
			const shares = (await models.PostSharing.find(
				{
					entityType: 'events',
					entityId: { $in: eventIds },
					status: 'approved',
				},
				'entityId targetId',
			).lean()) as { entityId: unknown; targetId: unknown }[];
			for (const share of shares) {
				const targetId = String(share.targetId || '');
				if (!OBJECT_ID.test(targetId)) continue;
				const eventId = String(share.entityId);
				const set = targetsByEvent.get(eventId) || new Set<string>();
				set.add(targetId);
				targetsByEvent.set(eventId, set);
			}
		} catch (error) {
			console.warn('Gagal memuat pemilik bersama event:', error);
		}
	}

	const userIds = new Set<string>();
	for (const n of nodes) {
		if (OBJECT_ID.test(creatorId(n))) userIds.add(creatorId(n));
	}
	targetsByEvent.forEach((set) => set.forEach((id) => userIds.add(id)));

	// Map mempertahankan urutan hasil query.
	const namesById = new Map<string, string>();
	if (userIds.size > 0) {
		try {
			const users = (await models.User.find(
				{ _id: { $in: Array.from(userIds) } },
				'name divisionLabel',
			).lean()) as any[];
			for (const user of users) {
				namesById.set(String(user._id), getPublisherDisplayName(user));
			}
		} catch (error) {
			console.warn('Gagal memuat nama penulis event:', error);
		}
	}
	const userOrder = Array.from(namesById.keys());

	for (const n of nodes) {
		const authors: string[] = [];
		const add = (name?: string) => {
			if (name && name !== 'Unknown' && !authors.includes(name)) {
				authors.push(name);
			}
		};
		add(namesById.get(creatorId(n)));
		const targets = targetsByEvent.get(nodeId(n));
		if (targets) {
			for (const userId of userOrder) {
				if (targets.has(userId)) add(namesById.get(userId));
			}
		}
		n.authorsDisplay = authors.join(' + ');
		n.authors = authors;
	}
}
