import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { jakartaDate, SEASON_IDS, SEASONS, seasonOn, seasonWindows, type SeasonId, type SeasonWindow } from '@shared/seasons';
import { CalendarDays, Eye, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Choice, EditorCard, Field, SaveBar, Toggle, useSection } from '../editors';
import { PageBanner } from '../page-scene';
import { previewSeason, useSeason } from '../season';
import { Preview, Select } from './art-editors';

const THEMES = SEASON_IDS.filter((id) => SEASONS[id].scene);
const THEME_OPTIONS = SEASON_IDS.map((id) => [id, SEASONS[id].label] as [SeasonId, string]).sort((a, b) => a[1].localeCompare(b[1], 'id'));
const format = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const short = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const span = (w: Pick<SeasonWindow, 'from' | 'to'>) => (w.from === w.to ? format.format(Date.parse(w.from)) : `${short.format(Date.parse(w.from))} sampai ${format.format(Date.parse(w.to))}`);

/** Tema yang sedang dilihat di pratinjau. */
function Sample() {
	const season = useSeason();
	return (
		<PageBanner name="profile" className="!mb-0">
			<div className="px-4 sm:px-8">
				<div className="w-banner-body">
					<h2 className="text-[28px] font-bold leading-tight sm:text-[36px]">{season?.label ?? 'Hari biasa'}</h2>
					<div className="mt-1 text-[15px]">{season ? season.greet : 'Tanpa hiasan. Pilih tema di bawah untuk melihatnya.'}</div>
				</div>
			</div>
		</PageBanner>
	);
}

export default function SeasonsEditor() {
	const state = useSection('seasons');
	const { draft, set } = state;
	const off = !state.canEdit;
	const [look, setLook] = useState<SeasonId | null>(null);
	const [editing, setEditing] = useState('');
	const today = jakartaDate();
	useEffect(() => previewSeason({ id: look, settings: draft }), [look, draft]);
	useEffect(() => () => previewSeason(null), []);

	/** Yang terdekat dari tiap tema; tema tanpa tanggal ada di akhir. */
	const calendar = useMemo(() => {
		const year = Number(today.slice(0, 4));
		return SEASON_IDS.map((id) => ({ id, next: [year - 1, year, year + 1].flatMap((y) => seasonWindows(id, y, draft.dates, draft.graduations)).find((w) => w.to >= today) }))
			.sort((a, b) => (a.next?.from ?? '9').localeCompare(b.next?.from ?? '9'));
	}, [today, draft.dates, draft.graduations]);
	const active = seasonOn(today, draft);

	const setDate = (id: SeasonId, from: string, to: string, before?: SeasonWindow) => {
		const year = (before?.from ?? from).slice(0, 4);
		set({ dates: [...draft.dates.filter((d) => !(d.id === id && d.from.startsWith(year))), { id, from, to: to < from ? from : to }] });
	};
	const setOwn = (i: number, patch: Partial<(typeof draft.own)[number]>) => set({ own: draft.own.map((o, k) => (k === i ? { ...o, ...patch } : o)) });

	return (
		<>
			<Preview><Sample /></Preview>
			<EditorCard title="Tema musiman" description="Hiasan kampus, topi Enco, dan ucapan yang berganti sendiri di hari besar. Berlaku di semua ilustrasi, pembuka situs, dan Enco.">
				<p role="status" className="flex items-start gap-2 rounded-lg bg-muted px-4 py-3 text-[15px]">
					<CalendarDays aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
					<span>{active ? <>Sekarang tampil: <b>{active.label}</b>{draft.mode === 'auto' ? `, ${span(active)}` : ''}.</> : 'Sekarang tidak ada tema yang tampil.'}</span>
				</p>
				<Choice label="Tema mengikuti" value={draft.mode} disabled={off} options={[['auto', 'Kalender hari besar'], ['fixed', 'Satu tema terus'], ['off', 'Dimatikan']]} onChange={(mode) => set({ mode })} />
				{draft.mode === 'fixed' ? <Field label="Tema yang dipakai">{(id) => <Select id={id} value={draft.fixed} disabled={off} options={THEME_OPTIONS} onChange={(fixed) => { set({ fixed }); setLook(null); }} />}</Field> : null}
				<div className="grid gap-x-8 md:grid-cols-2">
					<Toggle label="Enco memakai topi" hint="Peci, topi pesta, caping, dan lainnya sesuai harinya." checked={draft.hats} disabled={off || draft.mode === 'off'} onChange={(hats) => set({ hats })} />
					<Toggle label="Butiran dan kembang api" hint="Bergerak pelan di langit ilustrasi." checked={draft.bits} disabled={off || draft.mode === 'off'} onChange={(bits) => set({ bits })} />
				</div>
				<SaveBar state={state} />
			</EditorCard>

			<EditorCard title="Kalender" description="Matikan hari yang tidak ingin ditampilkan. Semua tanggal terisi sendiri sampai tahun 2100, dan wisuda dibaca dari pengumuman kampus. Bila ketetapan pemerintah berbeda, perbaiki di sini.">
				<ul className="divide-y rounded-lg border">
					{calendar.map(({ id, next }) => {
						const changed = !!next && draft.dates.some((d) => d.id === id && d.from === next.from);
						const open = editing === id;
						return (
							<li key={id} className="px-3 py-1">
								<div className="flex flex-wrap items-center gap-x-2">
									<div className="min-w-0 flex-1 basis-56"><Toggle label={SEASONS[id].label} hint={next ? `${span(next)}${changed ? ' (diubah)' : next.guess ? ' (perkiraan, menunggu pengumuman kampus)' : ''}` : 'Belum ada tanggalnya'} checked={!draft.hidden.includes(id)} disabled={off || draft.mode !== 'auto'} onChange={(on) => set({ hidden: on ? draft.hidden.filter((h) => h !== id) : [...draft.hidden, id] })} /></div>
									<Button type="button" variant={look === id ? 'default' : 'ghost'} aria-pressed={look === id} className="min-h-11 px-3" onClick={() => { setLook(look === id ? null : id); document.querySelector('[data-preview]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }}>
										<Eye aria-hidden className="mr-1.5 h-4 w-4" />Lihat
									</Button>
									<Button type="button" variant="ghost" aria-expanded={open} disabled={off} className="min-h-11 px-3" onClick={() => setEditing(open ? '' : id)}>
										<CalendarDays aria-hidden className="mr-1.5 h-4 w-4" />Tanggal
									</Button>
								</div>
								{open ? (
									<div className="flex flex-wrap items-end gap-3 pb-3">
										<Field label="Mulai">{(f) => <Input id={f} type="date" className="h-11" value={next?.from ?? ''} disabled={off} onChange={(e) => e.target.value && setDate(id, e.target.value, next?.to ?? e.target.value, next)} />}</Field>
										<Field label="Selesai">{(f) => <Input id={f} type="date" className="h-11" min={next?.from} value={next?.to ?? ''} disabled={off} onChange={(e) => e.target.value && setDate(id, next?.from ?? e.target.value, e.target.value, next)} />}</Field>
										{changed ? <Button type="button" variant="outline" disabled={off} className="min-h-11" onClick={() => set({ dates: draft.dates.filter((d) => !(d.id === id && d.from === next?.from)) })}><RotateCcw aria-hidden className="mr-1.5 h-4 w-4" />Tanggal semula</Button> : null}
									</div>
								) : null}
							</li>
						);
					})}
				</ul>
				<SaveBar state={state} />
			</EditorCard>

			<EditorCard title="Hari buatan sendiri" description="Misalnya acara besar himpunan. Hari ini didahulukan dari kalender.">
				{draft.own.length ? (
					<ul className="space-y-3">
						{draft.own.map((o, i) => (
							<li key={i} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr_auto]">
								<Field label="Nama hari">{(id) => <Input id={id} className="h-11" value={o.title} maxLength={60} disabled={off} onChange={(e) => setOwn(i, { title: e.target.value })} />}</Field>
								<Field label="Mulai">{(id) => <Input id={id} type="date" className="h-11" value={o.from} disabled={off} onChange={(e) => e.target.value && setOwn(i, { from: e.target.value, to: o.to < e.target.value ? e.target.value : o.to })} />}</Field>
								<Field label="Selesai">{(id) => <Input id={id} type="date" className="h-11" min={o.from} value={o.to} disabled={off} onChange={(e) => e.target.value && setOwn(i, { to: e.target.value })} />}</Field>
								<Field label="Hiasan">{(id) => <Select id={id} value={o.theme} disabled={off} options={THEME_OPTIONS.filter(([t]) => THEMES.includes(t))} onChange={(theme) => { setOwn(i, { theme }); setLook(theme); }} />}</Field>
								<Button type="button" variant="ghost" size="icon" className="h-11 w-11 text-destructive" aria-label={`Hapus ${o.title || 'hari ini'}`} disabled={off} onClick={() => set({ own: draft.own.filter((_, k) => k !== i) })}><Trash2 aria-hidden className="h-4 w-4" /></Button>
							</li>
						))}
					</ul>
				) : <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">Belum ada hari buatan sendiri.</p>}
				<Button type="button" variant="outline" className="min-h-11" disabled={off || draft.own.length >= 40} onClick={() => set({ own: [...draft.own, { title: 'Hari istimewa', from: today, to: today, theme: 'ultah' }] })}><Plus aria-hidden className="mr-2 h-4 w-4" />Tambah hari</Button>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}
