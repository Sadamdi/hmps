/** Pekerjaan yang menunggu tindakan pengurus, dihitung server sesuai izin. */
export const DASHBOARD_TODO_KEYS = ['karya', 'shortlink', 'payment', 'chat', 'feedback', 'bug'] as const;
export type DashboardTodoKey = (typeof DASHBOARD_TODO_KEYS)[number];
export interface DashboardTodoItem {
	key: DashboardTodoKey;
	count: number;
}
