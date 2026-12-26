import { cn } from '@/lib/utils';
import { CampusPiece, type CampusPieceName } from './campus';
import encoCarry from './scene/enco-carry.webp';
import encoFlag from './scene/enco-flag.webp';
import encoPhoto from './scene/enco-photo.webp';
import encoRead from './scene/enco-read.webp';
import encoSalute from './scene/enco-salute.webp';
import encoStudy from './scene/enco-study.webp';
import encoWave from './scene/enco-wave.webp';
import encoWork from './scene/enco-work.webp';
import { useUiConfig } from './use-ui-config';

/** Satu adegan per jenis halaman: Enco sedang melakukan isi halamannya di depan bagian kampus yang sesuai. */
const SCENES = {
	news: { enco: encoRead, width: 246, campus: 'desk' },
	gallery: { enco: encoPhoto, width: 261, campus: 'gate' },
	events: { enco: encoFlag, width: 379, campus: 'gate' },
	organization: { enco: encoSalute, width: 267, campus: 'rektorat' },
	profile: { enco: encoWave, width: 314, campus: 'rektorat' },
	prodi: { enco: encoStudy, width: 254, campus: 'saintek' },
	works: { enco: encoWork, width: 261, campus: 'desk' },
	store: { enco: encoCarry, width: 256, campus: 'store' },
} as const satisfies Record<string, { enco: string; width: number; campus: CampusPieceName }>;

export type PageSceneName = keyof typeof SCENES;

export function PageScene({ name, className }: { name: PageSceneName; className?: string }) {
	const { config } = useUiConfig();
	const scene = SCENES[name];
	const showEnco = config.mascot.enabled;
	const showCampus = config.decor.campusHeadings;
	if (!showEnco && !showCampus) return null;
	return (
		<div aria-hidden="true" className={cn('ui-scene', className)}>
			{showCampus ? <CampusPiece name={scene.campus} /> : null}
			{showEnco ? <img src={scene.enco} width={scene.width} height={440} alt="" decoding="async" draggable={false} className="ui-scene-enco" /> : null}
		</div>
	);
}
