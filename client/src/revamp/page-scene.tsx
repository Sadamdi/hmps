import { cn } from '@/lib/utils';
import type { UiConfig } from '@shared/ui-config';
import type { PageArt, Place } from '@shared/world';
import type { ReactNode } from 'react';
import { useUiConfig } from './use-ui-config';
import './world/banner.css';
import { POSE_IMAGE } from './world/poses';
import { SkyOrb, useSky } from './world/sky';
import { Strip } from './world/strip';

export type PageSceneName = PageArt extends `page_${infer Name}` ? Name : never;

/** Tetangga di kiri tempat utama; tidak sama dengan tempat utamanya. */
const neighbours = (place: Place): Place[] => {
	const [a, b] = (['garden', 'gate', 'flags'] as Place[]).filter((p) => p !== place);
	return [b, 'path', a, 'path', place, 'path'];
};

/** Kepala halaman bergambar: langit mengikuti jam, kampus dan Enco di sisi kanan, tulisan di sisi kiri. */
export function PageBanner({ name, children, preview, className }: { name: PageSceneName; children: ReactNode; /** Pratinjau dashboard: nilai yang belum disimpan */ preview?: UiConfig[PageArt]; className?: string }) {
	const { config } = useUiConfig();
	const { night, sky } = useSky();
	const art = preview ?? config[`page_${name}`];
	if (art.style !== 'scene') return <div className={cn('w-banner is-plain', className)}>{children}</div>;
	const showEnco = art.pose !== 'none' && config.mascot.enabled && !art.image;
	return (
		<div className={cn('w-banner', sky, night ? 'dark text-foreground' : 'w-daylight', className)}>
			{night ? <i aria-hidden="true" className="w-stars" /> : null}
			{art.image ? null : <SkyOrb />}
			<div aria-hidden="true" className="w-banner-art">
				{art.image ? (
					<img src={art.image} alt="" decoding="async" draggable={false} className="w-banner-own" />
				) : (
					<>
						<Strip places={neighbours(art.place)} night={night} />
						{showEnco ? <img src={POSE_IMAGE[art.pose as keyof typeof POSE_IMAGE]} height={440} alt="" decoding="async" draggable={false} className="w-banner-enco" /> : null}
					</>
				)}
			</div>
			<div className="w-banner-text">{children}</div>
		</div>
	);
}
