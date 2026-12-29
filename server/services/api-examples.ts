import type { Request } from 'express';
import { exampleValue, type ExampleKey } from '@shared/api-examples';
import * as models from '../../db/models';
import { slugOf } from './mascot-picks';
import { KaryaProject, KaryaShortlink, KaryaStudent } from '../models/karya';

const FRESH_MS = 10 * 60_000;
type Found = Partial<Record<ExampleKey, string>>;
const text = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : String(v));

/** Satu data terbaru; kosong bila tabelnya belum ada isinya. */
async function newest(model: any, filter: Record<string, unknown>, fields: string): Promise<any> {
	try {
		return (await model.find(filter).sort({ createdAt: -1 }).limit(1).select(fields).lean())[0] ?? {};
	} catch (error) {
		console.warn('[Swagger] contoh data tidak terbaca:', (error as Error).message);
		return {};
	}
}

let shared: { at: number; data: Promise<Found> } | undefined;
/** Data yang memang terbuka untuk umum. */
function publicExamples(): Promise<Found> {
	if (shared && Date.now() - shared.at < FRESH_MS) return shared.data;
	const data = (async (): Promise<Found> => {
		const m = models as any;
		const [berita, event, gallery, product, bundle, work, member, year, division] = await Promise.all([
			newest(m.Berita, { published: true }, 'slug'),
			newest(m.Event, { published: true }, 'title yearId'),
			newest(m.Library, { published: { $ne: false } }, 'title'),
			newest(m.StoreProduct, { published: true, isDeleted: { $ne: true }, stock: { $gt: 0 } }, 'slug'),
			newest(m.StoreBundle, { published: true, isActive: { $ne: false }, isDeleted: { $ne: true } }, 'slug'),
			newest(KaryaProject, { status: 'approved', visibility: 'public' }, 'slug studentId tags'),
			newest(m.Organization, {}, 'period'),
			newest(m.EventYear, {}, 'year'),
			newest(m.Division, {}, 'period'),
		]);
		const [eventYear, student] = await Promise.all([event.yearId ? newest(m.EventYear, { _id: event.yearId }, 'year') : {}, work.studentId ? newest(KaryaStudent, { _id: work.studentId }, 'username') : {}]) as any[];
		return {
			'berita.id': text(berita._id), 'berita.slug': text(berita.slug), 'event.id': text(event._id), 'event.slug': text(slugOf(event.title)), 'event.year': text(eventYear.year ?? year.year),
			'gallery.id': text(gallery._id), 'gallery.slug': text(slugOf(gallery.title)), 'product.id': text(product._id), 'product.slug': text(product.slug), 'bundle.id': text(bundle._id), 'bundle.slug': text(bundle.slug),
			'work.slug': text(work.slug), 'student.username': text(student.username), 'tag.name': text(work.tags?.[0]), 'member.id': text(member._id), 'period.name': text(member.period ?? division.period), 'year.id': text(year._id), 'division.id': text(division._id),
			'curriculum.year': await curriculumYear(m.ProdiContent),
		};
	})();
	shared = { at: Date.now(), data };
	data.catch(() => (shared = undefined));
	return data;
}
async function curriculumYear(model: any): Promise<string | undefined> {
	const { curriculumByYear } = await newest(model, {}, 'curriculumByYear.academicYear curriculumByYear.level');
	return text((curriculumByYear ?? []).find((c: any) => c?.academicYear && c.level !== 's2')?.academicYear);
}
/** Data yang hanya boleh dilihat owner. */
async function ownerExamples(): Promise<Found> {
	const m = models as any;
	const [user, role, code, community, feedback, bug, error, customer, chat, review, campaign, category, order, student, work, shortlink] = await Promise.all([
		newest(m.User, {}, '_id'), newest(m.Role, { name: { $ne: 'owner' } }, 'name'), newest(m.RegistrationCode, {}, '_id'), newest(m.Community, {}, '_id'), newest(m.Feedback, {}, '_id'), newest(m.BugReport, {}, '_id'), newest(m.SystemError, {}, '_id'),
		newest(m.Customer, {}, '_id'), newest(m.StoreChat, {}, '_id'), newest(m.StoreReview, {}, '_id'), newest(m.StoreDiscountCampaign, {}, '_id'), newest(m.StoreProductCategory, {}, '_id'), newest(m.StoreOrder, {}, 'orderNo'),
		newest(KaryaStudent, {}, '_id'), newest(KaryaProject, {}, '_id'), newest(KaryaShortlink, {}, '_id'),
	]);
	return {
		'user.id': text(user._id), 'role.id': text(role._id), 'role.name': text(role.name), 'code.id': text(code._id), 'community.id': text(community._id), 'feedback.id': text(feedback._id), 'bug.id': text(bug._id), 'systemError.id': text(error._id),
		'customer.id': text(customer._id), 'storeChat.id': text(chat._id), 'review.id': text(review._id), 'campaign.id': text(campaign._id), 'category.id': text(category._id), 'order.no': text(order.orderNo),
		'student.id': text(student._id), 'work.id': text(work._id), 'shortlink.id': text(shortlink._id),
	};
}

/**
 * Dokumen API dengan contoh yang menunjuk data sungguhan. Hanya endpoint baca (dan yang ditandai `x-asli`) yang diganti;
 * endpoint ubah dan hapus tetap memakai id kosong.
 */
export async function documentFor(req: Request, document: Record<string, any>): Promise<{ document: Record<string, any>; personal: boolean }> {
	const owner = (req.user as any)?.role === 'owner' && !req.isTenantRequest;
	const found: Found = { ...(await publicExamples()), ...(owner ? await ownerExamples() : {}) };
	const fill = (op: any) => {
		// Letak kode dan catatan penguji hanya untuk pengurus
		if (!req.user && op && typeof op === 'object' && !Array.isArray(op)) {
			const { 'x-kode': _code, 'x-lewati': _skip, 'x-harap': _expected, ...open } = op;
			op = open;
		}
		const keys = (op?.['x-asli'] ?? []) as ExampleKey[];
		const swaps = keys.filter((k) => found[k]).map((k) => [exampleValue(k), found[k]!] as const);
		if (!swaps.length) return op;
		const { responses, ...rest } = op;
		const filled = swaps.reduce((s, [from, to]) => s.replaceAll(`"${from}"`, JSON.stringify(to)), JSON.stringify(rest));
		return { ...JSON.parse(filled), responses };
	};
	const paths = Object.fromEntries(Object.entries<Record<string, any>>(document.paths).map(([at, item]) => [at, Object.fromEntries(Object.entries(item).map(([method, op]) => [method, fill(op)]))]));
	return { document: { ...document, paths }, personal: !!req.user };
}
