import { getTenantSlugFromPathname } from '@/lib/tenant-api-rewrite';

/**
 * Tampilan terakhir yang dipakai di perangkat ini, per situs/komunitas. Dipasang sebelum React berjalan
 * agar warna lama tidak sempat terlihat; setelah pengaturan termuat, UiMode yang menentukan.
 */
const keyOf = (slug: string | null) => `hmps-ui:${slug ? slug.toLowerCase() : 'main'}`;
const currentKey = () => keyOf(getTenantSlugFromPathname(window.location.pathname));

export function applyUiHint() {
	try {
		if (localStorage.getItem(currentKey()) === 'new') document.documentElement.setAttribute('data-ui', 'new');
	} catch {
		/* penyimpanan ditolak: menunggu pengaturan dari server */
	}
}

export function rememberUi(isNew: boolean) {
	try {
		if (isNew) localStorage.setItem(currentKey(), 'new');
		else localStorage.removeItem(currentKey());
	} catch {
		/* tidak apa-apa: hanya petunjuk */
	}
}

export const hasUiHint = () => document.documentElement.dataset.ui === 'new';
