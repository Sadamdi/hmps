import { cn } from '@/lib/utils';
import type { GuideLink, GuideSection, GuideStat } from '@shared/prodi-guide';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { useUiConfig } from '../use-ui-config';
import './guide.css';
import { EncoFigure } from './enco-figure';
import { SeasonSky, SeasonTile } from './season-art';
import { useSky } from './sky';
import { Strip } from './strip';

const TILES = import.meta.glob<string>('./img/walk/*.webp', { eager: true, query: '?url', import: 'default' });

function GuideAction({ link, main }: { link: GuideLink; main?: boolean }) {
	const className = cn('g-link ui-press', main && 'is-main');
	return link.external ? (
		<a href={link.href} target="_blank" rel="noopener noreferrer" className={className}>{link.label}<ExternalLink aria-hidden className="h-4 w-4" /></a>
	) : (
		<Link href={link.href} className={className}>{link.label}<ArrowRight aria-hidden className="h-4 w-4" /></Link>
	);
}

/** Gambar satu bagian: gambar unggahan, atau tempat di kampus dengan Enco. */
function Scene({ section }: { section: GuideSection }) {
	const { config } = useUiConfig();
	const { night, sky } = useSky();
	if (section.image) return <img src={section.image} alt="" loading="lazy" decoding="async" className="g-scene" />;
	return (
		<div aria-hidden className={cn('g-scene', sky)}>
			<img src={TILES[`./img/walk/${section.place}-${night ? 'night' : 'day'}.webp`]} alt="" width={735} height={612} loading="lazy" decoding="async" draggable={false} className="w-graded" />
			<SeasonTile index={section.id.length} night={night} />
			{section.pose !== 'none' && config.mascot.enabled ? <EncoFigure pose={section.pose} mode={config.guide.enco} className="g-enco" /> : null}
		</div>
	);
}

function Items({ items }: { items: string[] }) {
	// Nama pendek jadi label, kalimat jadi daftar bernomor
	return items.some((i) => i.length > 60) ? (
		<ol className="g-list">{items.map((i) => <li key={i}>{i}</li>)}</ol>
	) : (
		<ul className="g-tags">{items.map((i) => <li key={i}>{i}</li>)}</ul>
	);
}

/** Bagian penutup: ajakan mendaftar di depan gerbang kampus. */
function Closing({ section }: { section: GuideSection }) {
	const { config } = useUiConfig();
	const { night, sky } = useSky();
	return (
		<section id={section.id} aria-labelledby={`g-${section.id}`} className={cn('g-closing', sky, night ? 'dark text-foreground' : 'w-daylight')}>
			{night ? <i aria-hidden className="w-stars" /> : null}
			<SeasonSky />
			<div className="g-closing-text">
				<h2 id={`g-${section.id}`}>{section.heading}</h2>
				{section.paras.map((p) => <p key={p}>{p}</p>)}
				{section.items?.length ? <Items items={section.items} /> : null}
				<div className="g-links">{section.links.map((l, i) => <GuideAction key={l.href + l.label} link={l} main={!i} />)}</div>
			</div>
			<div aria-hidden className="g-closing-art">
				{section.image ? <img src={section.image} alt="" loading="lazy" className="g-closing-own" /> : <Strip places={['garden', 'path', 'saintek', 'path', section.place, 'path']} night={night} />}
				{!section.image && section.pose !== 'none' && config.mascot.enabled ? <EncoFigure pose={section.pose} mode={config.guide.enco} className="g-enco" /> : null}
			</div>
		</section>
	);
}

/** Isi panduan calon mahasiswa. Data dari `applyGuideConfig`, jadi sama dengan yang dibaca mesin pencari. */
export default function Guide({ stats, intro, sections }: { stats: GuideStat[]; intro: string; sections: GuideSection[] }) {
	const [active, setActive] = useState(sections[0]?.id ?? '');
	const box = useRef<HTMLDivElement>(null);
	const ids = sections.map((s) => s.id).join();
	useEffect(() => {
		const seen = new IntersectionObserver((list) => list.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-25% 0px -65%' });
		box.current?.querySelectorAll('section[id]').forEach((s) => seen.observe(s));
		return () => seen.disconnect();
	}, [ids]);
	const closing = sections.find((s) => s.id === 'daftar');
	return (
		<div ref={box} className="g-guide">
			{stats.length ? <dl className="g-facts">{stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl> : null}
			<div className="g-body">
				<nav aria-label="Isi panduan" className="g-nav">
					{sections.map((s) => (
						<a
							key={s.id}
							href={`#${s.id}`}
							aria-current={s.id === active ? 'true' : undefined}
							onClick={(e) => {
								e.preventDefault();
								document.getElementById(s.id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
								window.history.replaceState(window.history.state, '', `#${s.id}`);
							}}>
							{s.label}
						</a>
					))}
				</nav>
				<div className="g-main">
					{intro ? <p className="g-intro">{intro}</p> : null}
					{sections.filter((s) => s !== closing).map((s) => (
						<section key={s.id} id={s.id} aria-labelledby={`g-${s.id}`} className="g-section">
							<Scene section={s} />
							<div className="g-text">
								<h2 id={`g-${s.id}`}>{s.heading}</h2>
								{s.paras.map((p) => <p key={p}>{p}</p>)}
								{s.items?.length ? <Items items={s.items} /> : null}
								{s.links.length ? <div className="g-links">{s.links.map((l) => <GuideAction key={l.href + l.label} link={l} />)}</div> : null}
							</div>
						</section>
					))}
				</div>
			</div>
			{closing ? <Closing section={closing} /> : null}
		</div>
	);
}
