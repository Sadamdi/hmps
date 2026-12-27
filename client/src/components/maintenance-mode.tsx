import { usePublicBrand } from '@/hooks/use-public-brand';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import atlas from '@/revamp/run/atlas.json';
import atlasImage from '@/revamp/run/atlas.webp';
import campusDay from '@/revamp/run/campus-day.webp';
import campusNight from '@/revamp/run/campus-night.webp';
import parkDay from '@/revamp/run/park-day.webp';
import parkNight from '@/revamp/run/park-night.webp';
import { createRun } from '@/revamp/run/run';
import '@/revamp/run/run.css';
import { useUiConfig } from '@/revamp/use-ui-config';
import { useEffect, useRef } from 'react';

/** Halaman mode maintenance. Isinya sama dengan halaman saat situs dimatikan untuk pembaruan (ops/maintenance). */
export default function MaintenanceMode({ preview }: { preview?: boolean }) {
	const box = useRef<HTMLDivElement>(null);
	const { siteName, logoUrl } = usePublicBrand();
	const { config } = useUiConfig();
	const { title, text, game } = config.maintenance;
	const { basePath } = useTenant();
	const settingsUrl = useApiUrl('/settings');

	useEffect(() => {
		if (!box.current) return;
		return createRun(box.current, {
			brand: siteName,
			logo: logoUrl || undefined,
			title,
			text,
			game,
			atlas,
			images: { atlas: atlasImage, campusDay, campusNight, parkDay, parkNight },
			waiting: preview ? 'Ini pratinjau. Pengunjung melihatnya saat mode maintenance menyala.' : undefined,
			links: preview ? [{ label: 'Kembali ke Settings', href: `${basePath || ''}/dashboard/settings` }] : [{ label: 'Masuk pengurus', href: `${basePath || ''}/login` }],
			every: 20_000,
			check: preview
				? undefined
				: async () => {
						const res = await fetch(settingsUrl, { cache: 'no-store', credentials: 'include' });
						return res.ok && !(await res.json()).maintenanceMode;
					},
		});
	}, [siteName, logoUrl, title, text, game, preview, basePath, settingsUrl]);

	return <div ref={box} />;
}
