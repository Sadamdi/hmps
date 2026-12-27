import { useTenant } from '@/lib/tenant-context';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import type { UiConfig } from '@shared/ui-config';
import type { EncoMode, Pose } from '@shared/world';
import { useState, type CSSProperties } from 'react';
import board1 from './img/photo/board-1.webp';
import board2 from './img/photo/board-2.webp';
import board3 from './img/photo/board-3.webp';
import board4 from './img/photo/board-4.webp';
import cover from './img/photo/cover.webp';
import mission1 from './img/photo/mission-1.webp';
import mission2 from './img/photo/mission-2.webp';
import mission3 from './img/photo/mission-3.webp';
import { EncoFigure } from './enco-figure';
import { SeasonSky, SeasonTile } from './season-art';
import { SkyOrb, useSky } from './sky';
import { Strip } from './strip';
import './world.css';

type VisionConfig = UiConfig['vision'];
type Item = VisionConfig['items'][number] & { text: string };

/** Foto kegiatan bawaan himpunan pusat, dipakai selama belum ada yang diunggah. */
const DEFAULT_PHOTOS = [mission1, mission2, mission3];
const BOARD_PHOTOS = [[board1, 'Makrab 2025'], [board2, 'STATIK 2026'], [board3, 'IT Expo 2026'], [board4, 'Monitoring divisi']];

function Enco({ pose, mode, className }: { pose: Pose; mode: EncoMode; className?: string }) {
	return pose === 'none' ? null : <EncoFigure pose={pose} mode={mode} className={className} />;
}

/** Foto kegiatan, atau pemandangan kampus bila fotonya belum ada. */
function Picture({ item, className }: { item: Item; className?: string }) {
	const { night, sky } = useSky();
	return item.photo ? (
		<img src={thumb(item.photo, 960)} alt={item.caption} width={900} height={600} loading="lazy" decoding="async" className={className} />
	) : (
		<div className={cn('w-scene', sky, className)}><Strip places={['path', item.place, 'path']} night={night} /></div>
	);
}

const TILES = import.meta.glob<string>('./img/walk/*.webp', { eager: true, query: '?url', import: 'default' });

interface ViewProps {
	visi: string;
	items: Item[];
	config: VisionConfig;
	coverPhoto: string;
	community: boolean;
}

/**
 * Satu pemandangan kampus: papan visi di langitnya, dan satu tempat dengan beberapa Enco untuk tiap misi.
 * Di layar lebar petaknya bersambung; di HP tiap misi menjadi pemandangan sendiri.
 */
function Campus({ visi, items, config }: ViewProps) {
	const { night, sky } = useSky();
	const tile = (place: string) => TILES[`./img/walk/${place}-${night ? 'night' : 'day'}.webp`];
	const rows: Item[][] = [];
	for (let i = 0; i < items.length; i += 3) rows.push(items.slice(i, i + 3));
	return (
		<div className={cn('w-vista', sky)}>
			{night ? <i aria-hidden className="w-stars" /> : null}
			<SkyOrb />
			<SeasonSky />
			<div className="w-vista-head">
				<div className="w-vista-board">
					{config.enco !== 'off' ? <Enco mode={config.enco} pose={config.coverPose} className="w-vista-peek" /> : null}
					<div><h3>Visi</h3><p>{visi}</p></div>
				</div>
			</div>
			{rows.map((row, r) => (
					<ol key={r} className="w-vista-row" start={r * 3 + 1}>
						{row.map((m, i) => (
							<li key={i}>
								<div aria-hidden className="w-vista-place">
									<img src={m.image ? thumb(m.image, 960) : tile(m.place)} alt="" width={735} height={612} loading="lazy" decoding="async" draggable={false} className={m.image ? 'object-cover' : 'w-graded'} />
									{m.image ? null : <SeasonTile index={r * 3 + i} night={night} />}
									{config.enco !== 'off' ? (
										<div className="w-vista-crew">
											{m.friends.map((pose, k) => <Enco key={k} mode={config.enco} pose={pose} />)}
											<Enco mode={config.enco} pose={m.pose} className="is-main" />
										</div>
									) : null}
								</div>
								<div className="w-vista-text"><h3>{m.title}</h3><p>{m.text}</p></div>
							</li>
						))}
						{/* Baris yang belum penuh disambung jalan kampus supaya tidak bolong */}
						{Array.from({ length: 3 - row.length }, (_, k) => <li key={`isi-${k}`} aria-hidden className="is-filler"><div className="w-vista-place"><img src={tile('path')} alt="" width={735} height={612} loading="lazy" draggable={false} className="w-graded" /><SeasonTile index={row.length + k} night={night} /></div><div className="w-vista-text" /></li>)}
					</ol>
			))}
		</div>
	);
}

function Photos({ visi, items, config, coverPhoto }: ViewProps) {
	const { night, sky } = useSky();
	return (
		<>
			<div className="w-cover">
				{coverPhoto ? <img src={thumb(coverPhoto, 1280)} alt="" width={1280} height={853} decoding="async" className="w-cover-photo" /> : <div className={cn('w-scene w-cover-photo', sky)}><Strip places={['path', 'gate', 'path', 'saintek', 'path']} night={night} /></div>}
				<div className="w-cover-text"><h3>Visi</h3><p>{visi}</p></div>
				{config.enco !== 'off' ? <Enco mode={config.enco} pose={config.coverPose} className="w-cover-enco" /> : null}
			</div>
			{items.length ? (
				<ol className="w-missions">
					{items.map((m, i) => (
						<li key={i}>
							<figure><Picture item={m} />{m.photo && m.caption ? <figcaption>{m.caption}</figcaption> : null}</figure>
							{config.enco !== 'off' ? <Enco mode={config.enco} pose={m.pose} className="w-mission-enco" /> : null}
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
			{config.enco !== 'off' ? <Enco mode={config.enco} pose="read" className="w-board-enco" /> : null}
		</div>
	);
}

function Tour({ visi, items, config }: ViewProps) {
	const { night, sky } = useSky();
	const [at, setAt] = useState(0);
	const stops = [{ title: 'Visi', text: visi, place: 'gate' as const, pose: config.coverPose }, ...items.map((m) => ({ ...m, title: m.title }))];
	const stop = stops[at] ?? stops[0];
	return (
		<div className="w-tour" style={{ '--x': `${[72, 26, 50, 24][at % 4]}%` } as CSSProperties}>
			<div className={cn('w-scene', sky)}>
				{stops.map((s, i) => <Strip key={i} places={['path', s.place, 'path']} night={night} className={cn('w-tour-stop', i === at && 'is-active')} />)}
				<button type="button" aria-label="Lanjut ke bagian berikutnya" onClick={() => setAt((at + 1) % stops.length)}>
					{config.enco !== 'off' ? <Enco key={at} mode={config.enco} pose={stop.pose === 'none' ? 'wave' : stop.pose} /> : null}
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
		const saved = config.items[i] ?? { title: '', photo: '', caption: '', pose: 'cheer' as const, friends: [], place: 'garden' as const, image: '' };
		return { ...saved, text, title: saved.title || `Misi ${i + 1}`, photo: saved.photo || (isTenant ? '' : DEFAULT_PHOTOS[i] ?? '') };
	});
	const View = config.style === 'board' ? Board : config.style === 'tour' ? Tour : config.style === 'photos' ? Photos : Campus;
	return <View visi={visi} items={items} config={config} coverPhoto={config.cover || (isTenant ? '' : cover)} community={isTenant} />;
}
