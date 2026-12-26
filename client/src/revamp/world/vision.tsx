import { useTenant } from '@/lib/tenant-context';
import { useTheme } from '@/lib/theme';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import type { UiConfig } from '@shared/ui-config';
import type { Pose } from '@shared/world';
import { useState, type CSSProperties } from 'react';
import board1 from './img/photo/board-1.webp';
import board2 from './img/photo/board-2.webp';
import board3 from './img/photo/board-3.webp';
import board4 from './img/photo/board-4.webp';
import cover from './img/photo/cover.webp';
import mission1 from './img/photo/mission-1.webp';
import mission2 from './img/photo/mission-2.webp';
import mission3 from './img/photo/mission-3.webp';
import { POSE_IMAGE } from './poses';
import { Strip } from './strip';
import './world.css';

type VisionConfig = UiConfig['vision'];
type Item = VisionConfig['items'][number] & { text: string };

/** Foto kegiatan bawaan himpunan pusat, dipakai selama belum ada yang diunggah. */
const DEFAULT_PHOTOS = [mission1, mission2, mission3];
const BOARD_PHOTOS = [[board1, 'Makrab 2025'], [board2, 'STATIK 2026'], [board3, 'IT Expo 2026'], [board4, 'Monitoring divisi']];

function Enco({ pose, className }: { pose: Pose; className?: string }) {
	return pose === 'none' ? null : <img src={POSE_IMAGE[pose]} alt="" height={440} loading="lazy" decoding="async" draggable={false} className={className} />;
}

/** Foto kegiatan, atau pemandangan kampus bila fotonya belum ada. */
function Picture({ item, className }: { item: Item; className?: string }) {
	const { theme } = useTheme();
	return item.photo ? (
		<img src={thumb(item.photo, 960)} alt={item.caption} width={900} height={600} loading="lazy" decoding="async" className={className} />
	) : (
		<div className={cn('w-scene', theme === 'dark' && 'is-night', className)}><Strip places={['path', item.place, 'path']} night={theme === 'dark'} /></div>
	);
}

interface ViewProps {
	visi: string;
	items: Item[];
	config: VisionConfig;
	coverPhoto: string;
	community: boolean;
}

function Photos({ visi, items, config, coverPhoto }: ViewProps) {
	const { theme } = useTheme();
	return (
		<>
			<div className="w-cover">
				{coverPhoto ? <img src={thumb(coverPhoto, 1280)} alt="" width={1280} height={853} decoding="async" className="w-cover-photo" /> : <div className={cn('w-scene w-cover-photo', theme === 'dark' && 'is-night')}><Strip places={['path', 'gate', 'path', 'saintek', 'path']} night={theme === 'dark'} /></div>}
				<div className="w-cover-text"><h3>Visi</h3><p>{visi}</p></div>
				{config.enco ? <Enco pose={config.coverPose} className="w-cover-enco" /> : null}
			</div>
			{items.length ? (
				<ol className="w-missions">
					{items.map((m, i) => (
						<li key={i}>
							<figure><Picture item={m} />{m.photo && m.caption ? <figcaption>{m.caption}</figcaption> : null}</figure>
							{config.enco ? <Enco pose={m.pose} className="w-mission-enco" /> : null}
							<h3>{m.title}</h3>
							<p>{m.text}</p>
						</li>
					))}
				</ol>
			) : null}
		</>
	);
}

function Board({ visi, items, config, community }: ViewProps) {
	const { theme } = useTheme();
	const own = items.filter((m) => m.photo && !DEFAULT_PHOTOS.includes(m.photo)).map((m) => [m.photo, m.caption] as const);
	const photos = own.length ? own : community ? [] : BOARD_PHOTOS;
	return (
		<div className="w-board">
			<header>Mading</header>
			<div className="w-cork">
				<article className="w-paper"><h3>Visi</h3><p>{visi}</p></article>
				{photos.slice(0, 1).map(([src, text]) => <figure key={src}><img src={thumb(src, 640)} alt="" loading="lazy" /><figcaption>{text}</figcaption></figure>)}
				{items.map((m, i) => <article key={i} className={`w-note is-${i % 3}`}><h3>{m.title}</h3><p>{m.text}</p></article>)}
				{photos.slice(1, 4).map(([src, text]) => <figure key={src}><img src={thumb(src, 640)} alt="" loading="lazy" /><figcaption>{text}</figcaption></figure>)}
			</div>
			{config.enco ? <Enco pose="read" className={cn('w-board-enco', theme)} /> : null}
		</div>
	);
}

function Tour({ visi, items, config }: ViewProps) {
	const { theme } = useTheme();
	const [at, setAt] = useState(0);
	const night = theme === 'dark';
	const stops = [{ title: 'Visi', text: visi, place: 'gate' as const, pose: config.coverPose }, ...items.map((m) => ({ ...m, title: m.title }))];
	const stop = stops[at] ?? stops[0];
	return (
		<div className="w-tour" style={{ '--x': `${[72, 26, 50, 24][at % 4]}%` } as CSSProperties}>
			<div className={cn('w-scene', night && 'is-night')}>
				{stops.map((s, i) => <Strip key={i} places={['path', s.place, 'path']} night={night} className={cn('w-tour-stop', i === at && 'is-active')} />)}
				<button type="button" aria-label="Lanjut ke bagian berikutnya" onClick={() => setAt((at + 1) % stops.length)}>
					{config.enco ? <Enco key={at} pose={stop.pose === 'none' ? 'wave' : stop.pose} /> : null}
				</button>
			</div>
			<div aria-live="polite" className="w-bubble"><h3>{at ? `Misi: ${stop.title}` : 'Visi'}</h3><p>{stop.text}</p></div>
			<div role="group" aria-label="Bagian visi dan misi" className="w-modes">
				{stops.map((s, i) => <button key={i} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={cn('ui-chip ui-press', i === at && 'is-active')}>{s.title}</button>)}
			</div>
		</div>
	);
}

/** Visi dan misi bergambar. Kalimatnya dari tab Visi & Misi, gambarnya dari dashboard Ilustrasi. */
export default function VisionArt({ visi, misi, config }: { visi: string; misi: string[]; config: VisionConfig }) {
	const { isTenant } = useTenant();
	const items: Item[] = misi.map((text, i) => {
		const saved = config.items[i] ?? { title: '', photo: '', caption: '', pose: 'cheer' as const, place: 'garden' as const };
		return { ...saved, text, title: saved.title || `Misi ${i + 1}`, photo: saved.photo || (isTenant ? '' : DEFAULT_PHOTOS[i] ?? '') };
	});
	const View = config.style === 'board' ? Board : config.style === 'tour' ? Tour : Photos;
	return <View visi={visi} items={items} config={config} coverPhoto={config.cover || (isTenant ? '' : cover)} community={isTenant} />;
}
