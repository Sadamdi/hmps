import { cn } from '@/lib/utils';
import type { UiConfig } from '@shared/ui-config';
import { ENCO_ALWAYS, type PageArt, type Place } from '@shared/world';
import { useState, type ReactNode } from 'react';
import { useUiConfig } from './use-ui-config';
import './world/banner.css';
import { PlayableEnco } from './world/enco-play';
import type { VisiblePose } from './world/poses';
import { SeasonSky } from './world/season-art';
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
	const [playing, setPlaying] = useState(false);
	const art = preview ?? config[`page_${name}`];
	if (art.style !== 'scene') return <div className={cn('w-banner is-plain', className)}>{children}</div>;
	const showEnco = config.mascot.enabled || `page_${name}` === ENCO_ALWAYS;
	return (
		<div className={cn('w-banner', sky, night ? 'dark text-foreground' : 'w-daylight', playing && 'is-playing', className)}>
			{night ? <i aria-hidden="true" className="w-stars" /> : null}
			{art.image ? null : <SkyOrb />}
			{art.image ? null : <SeasonSky />}
			<div aria-hidden="true" className="w-banner-art">
				{art.image ? (
					<img src={art.image} alt="" decoding="async" draggable={false} className="w-banner-own" />
				) : (
					<Strip places={neighbours(art.place)} night={night} />
				)}
			</div>
			<div className="w-banner-text">{children}</div>
			{showEnco && !art.image ? <PlayableEnco pose={art.pose as VisiblePose} mode={art.enco} playing={playing} onPlay={setPlaying} /> : null}
		</div>
	);
}
