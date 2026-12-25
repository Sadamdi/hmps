import type { DashboardTodoItem, DashboardTodoKey } from '@shared/dashboard-todo';
import { KaryaProject, KaryaShortlink } from '../models/karya';

interface TodoContext {
	/** Model situs utama atau model komunitas yang sedang dibuka. */
	models: any;
	permissions: string[];
	isTenant: boolean;
	isOwner: boolean;
}

/** Jumlah pekerjaan yang menunggu, hanya untuk bagian yang boleh dibuka pengguna ini. */
export async function getDashboardTodo({ models, permissions, isTenant, isOwner }: TodoContext): Promise<DashboardTodoItem[]> {
	const can = (...keys: string[]) => keys.some((k) => permissions.includes(k));
	const counts: [DashboardTodoKey, Promise<number>][] = [];

	if (!isTenant && can('karya.view')) {
		counts.push(['karya', KaryaProject.countDocuments({ status: 'pending' })]);
		counts.push(['shortlink', KaryaShortlink.countDocuments({ status: 'pending' })]);
	}
	if (can('toko.manage')) {
		counts.push(['payment', models.StoreOrder.countDocuments({ status: { $ne: 'cancelled' }, 'payments.status': 'submitted' })]);
	}
	if (can('toko.view', 'toko.manage')) {
		counts.push(['chat', models.StoreChat.countDocuments({ unreadForAdmin: { $gt: 0 } })]);
	}
	if (can('feedback.view')) counts.push(['feedback', models.Feedback.countDocuments({ reply: null })]);
	if (!isTenant && isOwner) counts.push(['bug', models.BugReport.countDocuments({ status: 'open' })]);

	const values = await Promise.all(counts.map(([, n]) => n));
	return counts.map(([key], i) => ({ key, count: values[i] })).filter((item) => item.count > 0);
}
