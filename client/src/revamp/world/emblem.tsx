import { thumb } from '@/lib/thumb';
import { usePublicBrand } from '@/hooks/use-public-brand';
import type { AboutPageLambangItem } from '@shared/schema';
import type { UiConfig } from '@shared/ui-config';
import { useEffect, useRef, useState } from 'react';
import type { Emblem3d } from './emblem-3d';
import { EMBLEM_PARTS, type EmblemPart } from './emblem-data';
import './world.css';

/** Bagian lambang untuk tiap arti, dicocokkan dari awal kuncinya (kunci warna memuat kode hex). */
const MEANING: [string, readonly EmblemPart[]][] = [
	['Lingkaran', ['ring', 'letters']],
	['Bidikan', ['cross', 'crossUnder', 'arcs']],
	['Tulisan TI', ['ti', 'tiLine']],
	['Mata', ['eye', 'graph']],
	['Kurung Kurawal', ['eye']],
	['Grafik Linier', ['graph']],
	['Biru', ['ring', 'ti']],
	['Jingga', ['cross', 'crossUnder']],
	['Abu', ['arcs']],
	['Putih', ['disc']],
];
/** Arti yang terbuka saat bagian lambangnya ditekan */
const PART_MEANING: Record<EmblemPart, string> = {
	ring: 'Lingkaran',
	letters: 'Lingkaran',
	cross: 'Bidikan',
	crossUnder: 'Bidikan',
	arcs: 'Bidikan',
	ti: 'Tulisan TI',
	tiLine: 'Tulisan TI',
	eye: 'Mata',
	graph: 'Grafik Linier',
	disc: 'Putih',
};
const partsOf = (key: string) => MEANING.find(([start]) => key.startsWith(start))?.[1] ?? null;
const HEX = /\s*Hex Color:\s*#?([0-9a-f]{6})\b\.?/i;

const read = (item: AboutPageLambangItem) => ({
	key: item.key,
	title: item.title === 'Tulisan TI Berbentuk Puzzle' ? 'Tulisan TI' : item.title,
	fullTitle: item.title,
	text: (item.description || '').replace(HEX, ''),
	color: HEX.exec(item.description || '')?.[1] ?? '',
	image: item.imageUrl || '',
	parts: partsOf(item.key),
});

function FlatEmblem({ focus }: { focus: readonly EmblemPart[] | null }) {
	return (
		<svg viewBox="20 20 187 187" role="img" aria-label="Lambang himpunan" className="w-emblem-flat">
			{(Object.keys(EMBLEM_PARTS) as EmblemPart[]).map((name) => (
				<g key={name} fill={EMBLEM_PARTS[name].color} fillRule="evenodd" opacity={!focus || focus.includes(name) || name === 'disc' ? 1 : 0.12}>
					{EMBLEM_PARTS[name].paths.map((d) => <path key={d.slice(0, 40)} d={d} />)}
				</g>
			))}
		</svg>
	);
}

/** Lambang yang bisa diputar, ditekan per bagian, dan dibaca artinya. */
export default function Emblem({ items, config, community }: { items: AboutPageLambangItem[]; config: UiConfig['emblem']; community: boolean }) {
	const { siteName, logoUrl } = usePublicBrand();
	const meanings = items.map(read);
	const [picked, setPicked] = useState<string | null>(null);
	const [apart, setApart] = useState(false);
	const [flat, setFlat] = useState(false);
	const box = useRef<HTMLDivElement>(null);
	const model = useRef<Emblem3d | null>(null);
	// Bentuk vektornya milik himpunan pusat; komunitas memakai logonya sendiri pada keping
	const coin = community ? logoUrl : '';
	const show3d = config.style === 'model' && !flat && (!community || !!coin);
	const current = meanings.find((m) => m.key === picked);
	const focus = current?.parts ?? null;
	const keys = useRef(meanings);
	keys.current = meanings;
	const sway = useRef(config.sway);
	sway.current = config.sway;

	useEffect(() => {
		if (!show3d || !box.current) return;
		let gone = false;
		const target = box.current;
		import('./emblem-3d.js')
			.then(({ createEmblem }) => {
				if (gone) return;
				model.current = createEmblem(
					target,
					(part) => {
						const start = part && PART_MEANING[part];
						const next = start ? keys.current.find((m) => m.key.startsWith(start))?.key ?? null : null;
						setPicked((old) => (old === next ? null : next));
					},
					{ sway: sway.current, coin },
				);
			})
			// Perangkat tanpa WebGL tetap mendapat lambang datar
			.catch(() => !gone && setFlat(true));
		return () => {
			gone = true;
			model.current?.dispose();
			model.current = null;
		};
	}, [show3d, coin]);
	useEffect(() => model.current?.focus(focus), [focus]);
	useEffect(() => model.current?.explode(apart), [apart]);
	useEffect(() => model.current?.setSway(config.sway), [config.sway]);

	return (
		<div className="w-emblem">
			<div className="w-emblem-stage">
				{show3d ? (
					<div ref={box} role="img" aria-label={`Lambang ${siteName} tiga dimensi, bisa diputar`} className="w-emblem-view" />
				) : (
					<div className="w-emblem-view is-flat">{community ? (coin ? <img src={thumb(coin, 640)} alt={`Logo ${siteName}`} /> : null) : <FlatEmblem focus={focus} />}</div>
				)}
				{show3d && !community && config.explode ? (
					<button type="button" aria-pressed={apart} onClick={() => setApart((v) => !v)} className="w-button ui-press">
						{apart ? 'Pasang lagi' : 'Lepas bagiannya'}
					</button>
				) : null}
			</div>
			<div className="min-w-0">
				<div role="group" aria-label="Bagian lambang" className="ui-chips mb-4">
					{meanings.map((m) => (
						<button key={m.key} type="button" aria-pressed={m.key === picked} onClick={() => setPicked(m.key === picked ? null : m.key)} className={`ui-chip ui-press${m.key === picked ? ' is-active' : ''}`}>
							{m.color ? <span aria-hidden className="h-5 w-5 rounded-full border border-white/40" style={{ background: `#${m.color}` }} /> : null}
							{m.title}
						</button>
					))}
				</div>
				<div aria-live="polite" className="w-emblem-info">
					{current ? (
						<>
							<h3>{current.fullTitle}</h3>
							<p>{current.text}</p>
							{!current.parts && current.image ? <img src={thumb(current.image, 320)} alt="" loading="lazy" /> : null}
						</>
					) : (
						<>
							<h3>{siteName}</h3>
							<p>{show3d ? 'Putar lambangnya sesukamu, lalu tekan satu bagian untuk tahu artinya.' : 'Tekan satu bagian untuk tahu artinya.'}</p>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
