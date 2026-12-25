import { getDivisionFromPosition } from '@/lib/org-structure-division';
import type { UiConfig } from '@shared/ui-config';

export interface OrgMember {
	_id?: string;
	id?: string | number;
	name: string;
	position: string;
	period: string;
	imageUrl: string;
}

export interface OrgDivision {
	name: string;
	displayName: string;
	description: string;
	color: string;
	logo: string;
	positions: string[];
	sortOrder: number;
}

export interface OrgGroup {
	id: string;
	label: string;
	description: string;
	color: string;
	isCore: boolean;
	/** Ketua (dan wakil untuk kelompok inti) */
	leaders: OrgMember[];
	members: OrgMember[];
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const isLeader = (position: string, core: boolean) =>
	core ? /^(wakil\s+)?ketua\b/i.test(position.trim()) : /^ketua\b/i.test(position.trim());

/**
 * Susun anggota menjadi kelompok memakai data divisi periode itu (urutan, nama, keterangan dari dashboard).
 * Jabatan yang belum terdaftar di divisi mana pun dikelompokkan dari namanya, jadi tidak ada orang yang hilang.
 */
export function buildGroups(
	members: OrgMember[],
	divisions: OrgDivision[],
	positions: { name: string; order: number }[],
	config: Pick<UiConfig['structure'], 'groupOrder' | 'hiddenGroups'>,
): OrgGroup[] {
	const byPosition = new Map<string, OrgDivision>();
	const byLabel = new Map<string, OrgDivision>();
	for (const d of divisions) {
		for (const p of d.positions) byPosition.set(norm(p), d);
		byLabel.set(norm(d.displayName), d);
		byLabel.set(norm(d.name.replace(/_/g, ' ')), d);
		byLabel.set(norm(getDivisionFromPosition(`Anggota Divisi ${d.displayName}`)), d);
	}
	const order = new Map(positions.map((p) => [norm(p.name), p.order]));
	const groups = new Map<string, OrgGroup & { sort: number }>();

	for (const member of members) {
		const guess = getDivisionFromPosition(member.position);
		const division = byPosition.get(norm(member.position)) || byLabel.get(norm(guess));
		const core = guess === 'BPH' || norm(division?.name || '') === 'bph';
		const label = division?.displayName || guess;
		let group = groups.get(label);
		if (!group) {
			group = {
				id: norm(label).replace(/[^a-z0-9]+/g, '-'),
				label,
				description: division?.description || '',
				color: division?.color || '',
				isCore: core,
				leaders: [],
				members: [],
				sort: core ? -1 : division ? division.sortOrder : 9_999,
			};
			groups.set(label, group);
		}
		(isLeader(member.position, core) ? group.leaders : group.members).push(member);
	}

	const wanted = new Map(config.groupOrder.map((label, i) => [norm(label), i]));
	const hidden = new Set(config.hiddenGroups.map(norm));
	const byOrder = (a: OrgMember, b: OrgMember) => (order.get(norm(a.position)) ?? 999) - (order.get(norm(b.position)) ?? 999);

	return Array.from(groups.values())
		.filter((g) => !hidden.has(norm(g.label)))
		.sort((a, b) => {
			const wa = wanted.get(norm(a.label)) ?? Infinity;
			const wb = wanted.get(norm(b.label)) ?? Infinity;
			if (wa !== wb) return wa < wb ? -1 : 1;
			return a.sort - b.sort || a.label.localeCompare(b.label, 'id');
		})
		.map(({ sort: _sort, ...g }) => ({
			...g,
			// Ketua selalu sebelum wakil, lalu mengikuti urutan jabatan
			leaders: [...g.leaders].sort(
				(a, b) => Number(/^wakil/i.test(a.position)) - Number(/^wakil/i.test(b.position)) || byOrder(a, b),
			),
			members: [...g.members].sort(byOrder),
		}));
}

export const groupSize = (g: OrgGroup) => g.leaders.length + g.members.length;

export const memberKey = (m: OrgMember, i: number) => String(m._id ?? m.id ?? `${m.name}-${m.position}-${i}`);

export const sortPeriods = (periods: string[]) =>
	[...periods].sort((a, b) => parseInt(b, 10) - parseInt(a, 10));

export function searchMembers(groups: OrgGroup[], query: string): OrgMember[] {
	const words = norm(query).split(' ').filter(Boolean);
	if (!words.length) return [];
	return groups
		.flatMap((g) => [...g.leaders, ...g.members])
		.filter((m) => {
			const hay = norm(`${m.name} ${m.position}`);
			return words.every((w) => hay.includes(w));
		});
}
