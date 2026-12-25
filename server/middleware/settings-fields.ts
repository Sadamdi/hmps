import type { NextFunction, Request, Response } from 'express';
import { mainStorage } from '../main-storage';

/**
 * Kolom `PUT /api/settings` yang boleh diubah oleh pemegang izin konten, selain owner/admin.
 * Tombol Edit di dashboard Profil dan Kelembagaan mengikuti izin yang sama.
 */
export const SETTINGS_FIELDS_BY_PERMISSION: Record<string, readonly string[]> = {
	'kelembagaan.edit': ['visionMission'],
	'profil.edit': [
		'aboutUs',
		'aboutVideoUrl',
		'aboutVideoGdriveUrl',
		'aboutPageIntro',
		'aboutPageTrackRecord',
		'aboutPageLambang',
		'logoUrl',
		'chairpersonPhoto',
		'chairpersonName',
		'chairpersonTitle',
		'viceChairpersonPhoto',
		'viceChairpersonName',
		'viceChairpersonTitle',
		'divisionHeads',
		'divisionLogos',
		'divisionNames',
		'divisionColors',
	],
};

/** Semua kolom harus tercakup izin; satu kolom di luar izin menolak seluruh permintaan. */
export function canEditSettingsFields(fields: string[], permissions: string[]): boolean {
	const allowed = new Set(permissions.flatMap((p) => (Object.hasOwn(SETTINGS_FIELDS_BY_PERMISSION, p) ? SETTINGS_FIELDS_BY_PERMISSION[p] : [])));
	return fields.length > 0 && fields.every((f) => allowed.has(f));
}

export async function authorizeSettingsUpdate(req: Request, res: Response, next: NextFunction) {
	try {
		if (!req.user) return res.status(401).json({ message: 'Authentication required' });
		if (['owner', 'admin'].includes(req.user.role)) return next();
		let permissions: string[];
		if (req.isTenantRequest && req.tenantModels) {
			const { createTenantStorage } = await import('../tenant-storage');
			permissions = await createTenantStorage(req.tenantModels).getUserPermissions(String(req.user._id));
		} else {
			permissions = await mainStorage.getUserPermissions(String(req.user._id));
		}
		if (!canEditSettingsFields(Object.keys(req.body || {}), permissions)) {
			return res.status(403).json({ message: 'You do not have permission to access this resource' });
		}
		return next();
	} catch (error) {
		console.error('Settings permission check error:', error);
		return res.status(500).json({ message: 'Internal server error' });
	}
}
