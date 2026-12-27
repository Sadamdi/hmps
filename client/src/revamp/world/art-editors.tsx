import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { apiErrorText, apiRequest } from '@/lib/queryClient';
import { useTenant } from '@/lib/tenant-context';
import { thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import type { AboutPageLambangItem, AboutPageTrackRecordItem } from '@shared/schema';
import type { ArtSection, UiConfig } from '@shared/ui-config';
import { parseVisionMission } from '@shared/vision-mission';
import { ENCO_ALWAYS, guessRoom, PAGE_ART, PLACE_LABEL, PLACES, POSE_LABEL, POSES, ROOM_LABEL, ROOMS, TIME_LABEL, TIMES, type EncoMode, type PageArt, type Place, type Pose, type Room } from '@shared/world';
import { useQuery } from '@tanstack/react-query';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Choice, EditorCard, Field, MoveButtons, move, SaveBar, Toggle, useGroupLabels, useSection } from '../editors';
import { loadIntro } from '../intro';
import { introSeason } from '@shared/season-intro';
import { useSeason } from '../season';
import { useUiConfig } from '../use-ui-config';
import { PageBanner, type PageSceneName } from '../page-scene';
import GuideEditor from './guide-editor';
import { POSE_IMAGE, POSE_MOVE } from './poses';
import { TimePicker, useSky } from './sky';
import { Strip, stripImage } from './strip';
import { encoWalk } from './enco-art';
import SeasonsEditor from './seasons-editor';

const sections = () => import('./sections');
const HistoryPreview = lazy(() => sections().then((m) => ({ default: m.HistorySection })));
const EmblemPreview = lazy(() => sections().then((m) => ({ default: m.EmblemSection })));
const VisionPreview = lazy(() => sections().then((m) => ({ default: m.VisionSection })));
const TeamPreview = lazy(() => import('./team'));

type Settings = { aboutPageTrackRecord?: AboutPageTrackRecordItem[]; aboutPageLambang?: AboutPageLambangItem[]; visionMission?: string; logoUrl?: string };
const useSettings = () => useQuery<Settings>({ queryKey: ['/api/settings'] }).data ?? {};

const SELECT = 'h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:text-sm';

export function Select<T extends string>({ id, label, value, options, onChange, disabled }: { id?: string; label?: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
	return (
		<select id={id} aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)} className={SELECT}>
			{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
		</select>
	);
}
export const PLACE_OPTIONS = PLACES.map((p) => [p, PLACE_LABEL[p]] as [Place, string]);
export const POSE_OPTIONS = POSES.map((p) => [p, POSE_LABEL[p]] as [Pose, string]);

/** Unggah satu gambar ilustrasi. Gambar lama dihapus server setelah pengaturannya disimpan. */
export function ImageField({ section, label, hint, value, onChange, disabled }: { section: ArtSection; label: string; hint?: string; value: string; onChange: (url: string) => void; disabled?: boolean }) {
	const id = useId();
	const input = useRef<HTMLInputElement>(null);
	const { toast } = useToast();
	const [busy, setBusy] = useState(false);
	const upload = async (file?: File) => {
		if (!file) return;
		if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) return void toast({ title: 'Bukan gambar', description: 'Pilih berkas JPG, PNG, WebP, atau HEIC.', variant: 'destructive' });
		setBusy(true);
		try {
			const body = new FormData();
			body.append('file', file);
			const { data } = await (await apiRequest('POST', `/api/settings/ui/${section}/image`, body)).json();
			onChange(data.url);
		} catch (e) {
			toast({ title: 'Gagal mengunggah', description: apiErrorText(e, 'Coba lagi, atau pakai gambar yang lebih kecil.'), variant: 'destructive' });
		} finally {
			setBusy(false);
			if (input.current) input.current.value = '';
		}
	};
	return (
		<div className="min-w-0">
			<label htmlFor={id} className="text-[15px] font-medium">{label}</label>
			{hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
			<div className="mt-1.5 flex items-center gap-2">
				{value ? <img src={thumb(value, 320)} alt="" className="h-14 w-20 shrink-0 rounded-md border object-cover" /> : null}
				<input ref={input} id={id} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} disabled={disabled || busy} onChange={(e) => void upload(e.target.files?.[0])} />
				<Button type="button" variant="outline" className="min-h-11" disabled={disabled || busy} onClick={() => input.current?.click()}>
					{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <ImagePlus className="mr-2 h-4 w-4" aria-hidden />}
					{busy ? 'Mengunggah' : value ? 'Ganti' : 'Unggah gambar'}
				</Button>
				{value ? <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Lepas ${label.toLowerCase()}`} disabled={disabled || busy} onClick={() => onChange('')}><X className="h-4 w-4" aria-hidden /></Button> : null}
			</div>
		</div>
	);
}

/** Pilihan bergambar: gambar dan namanya jadi satu tombol. */
function PictureChoice<T extends string>({ label, value, options, onChange, disabled, contain }: { label: string; value: T; options: { value: T; label: string; image?: string }[]; onChange: (v: T) => void; disabled?: boolean; contain?: boolean }) {
	const { sky } = useSky();
	return (
		<fieldset disabled={disabled} className="min-w-0">
			<legend className="text-[15px] font-medium">{label}</legend>
			<div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
				{options.map((o) => (
					<button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={cn('overflow-hidden rounded-xl border-2 bg-card text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60', o.value === value ? 'border-primary' : 'border-border hover:border-input')}>
						<span className={cn('block h-[76px] bg-[image:var(--sky)]', sky)}>
							{o.image ? <img src={o.image} alt="" loading="lazy" className={cn('h-full w-full', contain ? 'object-contain p-1' : 'w-graded object-cover object-bottom')} /> : null}
						</span>
						<span className={cn('block px-2 py-1.5 text-[13px] font-medium leading-4', o.value === value && 'text-primary')}>{o.label}</span>
					</button>
				))}
			</div>
		</fieldset>
	);
}

function PlaceChoice({ value, onChange, disabled }: { value: Place; onChange: (v: Place) => void; disabled?: boolean }) {
	const { night } = useSky();
	return <PictureChoice label="Tempat" value={value} disabled={disabled} onChange={onChange} options={PLACES.map((p) => ({ value: p, label: PLACE_LABEL[p], image: stripImage(p, night) }))} />;
}
function PoseChoice({ value, onChange, disabled }: { value: Pose; onChange: (v: Pose) => void; disabled?: boolean }) {
	return <PictureChoice label="Gaya Enco" contain value={value} disabled={disabled} onChange={onChange} options={POSES.flatMap((p) => (p === 'none' ? [] : [{ value: p as Pose, label: POSE_LABEL[p], image: POSE_IMAGE[p] }]))} />;
}
/** Saklar Enco milik satu ilustrasi. */
export function EncoChoice({ value, onChange, disabled, always }: { value: EncoMode; onChange: (v: EncoMode) => void; disabled?: boolean; /** Enco tidak bisa dihilangkan di sini */ always?: boolean }) {
	const options: [EncoMode, string][] = [['move', 'Bergerak'], ['still', 'Diam'], ['off', 'Tidak ada']];
	return <Choice label="Enco" hint={always ? 'Di kepengurusan Enco selalu ada.' : undefined} value={value} disabled={disabled} options={always ? options.slice(0, 2) : options} onChange={onChange} />;
}

/** Pratinjau langsung dari nilai yang belum disimpan. */
export function Preview({ children, times = true }: { children: ReactNode; /** Tampilkan pilihan pagi sampai malam */ times?: boolean }) {
	return (
		<div className="overflow-hidden rounded-xl border bg-background" data-preview>
			<div className="flex flex-wrap items-center justify-between gap-x-4 border-b px-4 py-1">
				<p className="text-sm font-medium text-muted-foreground">Pratinjau</p>
				{times ? <TimePicker /> : null}
			</div>
			<Suspense fallback={<p className="p-10 text-center text-muted-foreground">Memuat pratinjau...</p>}>{children}</Suspense>
		</div>
	);
}
const ClassicNote = ({ where }: { where: string }) => <p className="p-10 text-center text-muted-foreground">Memakai tampilan lama tanpa ilustrasi. Isinya diatur di {where}.</p>;

/** Pilihan yang bisa dinyalakan dan diurutkan; minimal satu tetap menyala. */
function OrderedChoice<T extends string>({ title, hint, all, value, onChange, disabled }: { title: string; hint: string; all: [T, string][]; value: T[]; onChange: (v: T[]) => void; disabled?: boolean }) {
	const ordered = [...value, ...all.map(([v]) => v).filter((v) => !value.includes(v))];
	return (
		<div>
			<h3 className="text-[15px] font-medium">{title}</h3>
			<p className="text-sm text-muted-foreground">{hint}</p>
			<ul className="mt-2 divide-y rounded-lg border">
				{ordered.map((v) => {
					const on = value.includes(v);
					const label = all.find(([x]) => x === v)?.[1] ?? v;
					return (
						<li key={v} className="flex items-center gap-2 px-3 py-1">
							<span className="min-w-0 flex-1"><Toggle label={label} checked={on} disabled={disabled || (on && value.length === 1)} onChange={(yes) => onChange(yes ? [...value, v] : value.filter((x) => x !== v))} /></span>
							<MoveButtons index={on ? value.indexOf(v) : 0} count={on ? value.length : 1} label={label} disabled={disabled} onMove={(to) => onChange(move(value, value.indexOf(v), to))} />
						</li>
					);
				})}
			</ul>
		</div>
	);
}

function OpeningEditor() {
	const state = useSection('opening');
	const { draft, set } = state;
	const { config } = useUiConfig();
	const { night, sky, time } = useSky();
	const season = useSeason();
	const off = !state.canEdit;
	const logo = useSettings().logoUrl ?? '';
	const stage = useRef<HTMLDivElement>(null);
	const running = useRef<{ stop: () => void }>();
	const [playing, setPlaying] = useState(false);
	const [failed, setFailed] = useState(false);
	useEffect(() => () => running.current?.stop(), []);
	const play = async (short: boolean) => {
		setFailed(false);
		try {
			const intro = await loadIntro();
			running.current?.stop();
			if (!stage.current) return;
			setPlaying(true);
			running.current = intro.play(
				{ sky: { ...config.sky, mode: time }, name: draft.title, line: draft.line, logo: logo ? thumb(logo, 320) : '', places: draft.places.map((p) => [stripImage(p, false), stripImage(p, true)]), enco: draft.encoShow, walk: encoWalk('').frames, hello: POSE_IMAGE.wave, wave: POSE_MOVE.wave, ...introSeason(season, config.seasons.hats) },
				{ host: stage.current, short, done: () => setPlaying(false) },
			);
		} catch {
			setFailed(true);
		}
	};
	return (
		<>
			<Preview>
				<div ref={stage} className={cn('relative aspect-[3/4] w-full overflow-hidden bg-[image:var(--sky)] [container-type:size] sm:aspect-[16/8]', sky)}>
					{playing ? null : (
						<div className="flex h-full flex-col items-center justify-center gap-2">
							<Strip places={draft.places} night={night} className="absolute bottom-0 left-1/2 -translate-x-1/2 [--s:36cqh]" />
							<Button type="button" className="relative min-h-11" onClick={() => void play(false)}>Putar pembuka</Button>
							<Button type="button" variant="secondary" className="relative min-h-11" onClick={() => void play(true)}>Putar versi singkat</Button>
						</div>
					)}
				</div>
			</Preview>
			{failed ? <p role="alert" className="text-sm text-destructive">Pratinjau gagal dimuat. Coba lagi.</p> : null}
			<EditorCard title="Pembuka situs" description="Animasi saat situs utama dibuka dari luar. Pengunjung bisa melewatinya dengan menekan layar. Perubahan tampil di situs paling lama dua menit setelah disimpan.">
				<Toggle label="Tampilkan pembuka" checked={draft.enabled} disabled={off} onChange={(enabled) => set({ enabled })} />
				<Choice label="Saat halaman dimuat ulang" value={draft.reload} disabled={off || !draft.enabled} options={[['short', 'Versi singkat'], ['full', 'Versi utuh'], ['off', 'Tanpa pembuka']]} onChange={(reload) => set({ reload })} />
				<Choice label="Enco" hint="Saat situs dibuka ia berjalan masuk lalu melambai. Saat dimuat ulang ia berlari melintas." value={draft.encoShow} disabled={off || !draft.enabled} options={[['always', 'Selalu'], ['first', 'Hanya saat situs dibuka'], ['off', 'Tidak ada']]} onChange={(encoShow) => set({ encoShow })} />
				<div className="grid gap-4 md:grid-cols-2">
					<Field label="Nama">{(id) => <Input id={id} className="h-11" value={draft.title} maxLength={32} disabled={off} onChange={(e) => set({ title: e.target.value })} />}</Field>
					<Field label="Keterangan">{(id) => <Input id={id} className="h-11" value={draft.line} maxLength={60} disabled={off} onChange={(e) => set({ line: e.target.value })} />}</Field>
				</div>
				<div>
					<h3 className="text-[15px] font-medium">Pemandangan, dari kiri ke kanan</h3>
					<p className="text-sm text-muted-foreground">Di HP yang terlihat hanya bagian tengahnya.</p>
					<div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
						{draft.places.map((p, i) => <Field key={i} label={i === 2 ? 'Tengah' : `Tempat ${i + 1}`}>{(id) => <Select id={id} value={p} disabled={off} options={PLACE_OPTIONS} onChange={(place) => set({ places: draft.places.map((x, k) => (k === i ? place : x)) })} />}</Field>)}
					</div>
				</div>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

function SkyEditor() {
	const state = useSection('sky');
	const { draft, set } = state;
	const off = !state.canEdit;
	return (
		<>
			<Preview>
				<PageBanner name="profile" className="!mb-0"><div className="px-4 sm:px-8"><div className="w-banner-body"><h2 className="text-[28px] font-bold leading-tight sm:text-[36px]">Suasana kampus</h2></div></div></PageBanner>
			</Preview>
			<EditorCard title="Suasana" description="Pagi, siang, sore, dan malam untuk semua ilustrasi: kepala halaman, sejarah, visi misi, dan footer.">
				<Choice label="Suasana mengikuti" value={draft.mode} disabled={off} options={[['clock', 'Jam pengunjung'], ['theme', 'Tema terang atau gelap'], ...TIMES.map((t) => [t, `Selalu ${TIME_LABEL[t].toLowerCase()}`] as [typeof t, string])]} onChange={(mode) => set({ mode })} />
				{draft.mode === 'clock' ? (
					<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
						{TIMES.map((t) => <Field key={t} label={`${TIME_LABEL[t]} mulai`}>{(id) => <Input id={id} type="time" required className="h-11" value={draft.starts[t]} disabled={off} onChange={(e) => set({ starts: { ...draft.starts, [t]: e.target.value } })} />}</Field>)}
					</div>
				) : null}
				<Toggle label="Pengunjung bisa mengganti suasana" hint="Dengan menekan matahari atau bulan. Hanya berlaku selama halaman dibuka." checked={draft.pick} disabled={off} onChange={(pick) => set({ pick })} />
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

function EmblemEditor() {
	const state = useSection('emblem');
	const { draft, set } = state;
	const off = !state.canEdit;
	const items = useSettings().aboutPageLambang ?? [];
	return (
		<>
			<Preview times={false}>{draft.style === 'classic' ? <ClassicNote where="Profil, tab Filosofi" /> : <EmblemPreview items={items} preview={draft} />}</Preview>
			<EditorCard title="Lambang" description="Bagian Filosofi di halaman Profil. Arti tiap bagian diatur di Profil, tab Filosofi.">
				<Choice label="Bentuk" value={draft.style} disabled={off} options={[['model', 'Lambang 3D'], ['parts', 'Lambang datar'], ['classic', 'Klasik']]} onChange={(style) => set({ style })} />
				<div className="grid gap-x-8 lg:grid-cols-2">
					<Toggle label="Berayun sendiri" hint="Bergerak pelan saat tidak disentuh." checked={draft.sway} disabled={off || draft.style !== 'model'} onChange={(sway) => set({ sway })} />
					<Toggle label="Tombol Lepas bagiannya" checked={draft.explode} disabled={off || draft.style !== 'model'} onChange={(explode) => set({ explode })} />
				</div>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

const MODES: [UiConfig['history']['modes'][number], string][] = [['walk', 'Jalan ke samping'], ['map', 'Jalan ke bawah'], ['list', 'Daftar']];

function HistoryEditor() {
	const state = useSection('history');
	const { draft, set } = state;
	const { night, sky } = useSky();
	const off = !state.canEdit;
	const records = useSettings().aboutPageTrackRecord ?? [];
	const years = [...records].sort((a, b) => parseInt(a.year, 10) - parseInt(b.year, 10));
	const entry = (year: string) => draft.years.find((y) => y.year === year);
	const setYear = (year: string, patch: Partial<UiConfig['history']['years'][number]>) => {
		const base = entry(year) ?? { year, place: 'garden' as const, note: '', photo: '' };
		set({ years: [...draft.years.filter((y) => y.year !== year), { ...base, ...patch }].sort((a, b) => a.year.localeCompare(b.year)) });
	};
	return (
		<>
			<Preview>{draft.style === 'classic' ? <ClassicNote where="Profil, tab Sejarah" /> : <HistoryPreview records={records} preview={draft} />}</Preview>
			<EditorCard title="Sejarah" description="Bagian Sejarah di halaman Profil. Tahun, ketua, dan divisi diatur di Profil, tab Sejarah.">
				<Choice label="Gaya" value={draft.style} disabled={off} options={[['scene', 'Bergambar'], ['classic', 'Klasik']]} onChange={(style) => set({ style })} />
				<OrderedChoice title="Bentuk yang bisa dipilih pengunjung" hint="Yang paling atas langsung terbuka." all={MODES} value={draft.modes} disabled={off} onChange={(modes) => set({ modes })} />
				<Toggle label="Foto ketua tiap periode" hint="Diambil otomatis dari Kelembagaan. Periode yang ketuanya masih memakai logo tampil tanpa foto." checked={draft.faces} disabled={off} onChange={(faces) => set({ faces })} />
				<EncoChoice value={draft.enco} disabled={off} onChange={(enco) => set({ enco })} />
				<div>
					<h3 className="text-[15px] font-medium">Tempat tiap tahun</h3>
					<ul className="mt-2 divide-y rounded-lg border">
						{years.map((r) => {
							const e = entry(r.year);
							return (
								<li key={r.year} className="grid gap-3 p-3 md:grid-cols-[88px_minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-end">
									<div className="flex items-center gap-3 md:block">
										<span className={cn('block h-14 w-[70px] overflow-hidden rounded-md bg-[image:var(--sky)]', sky)}><img src={stripImage(e?.place ?? 'garden', night)} alt="" className="w-graded h-full w-full object-cover object-bottom" /></span>
										<b className="text-lg leading-7">{r.year}</b>
									</div>
									<Field label="Tempat">{(id) => <Select id={id} value={e?.place ?? 'garden'} disabled={off} options={PLACE_OPTIONS} onChange={(place) => setYear(r.year, { place })} />}</Field>
									<Field label="Catatan">{(id) => <Input id={id} className="h-11" value={e?.note ?? ''} maxLength={90} disabled={off} onChange={(ev) => setYear(r.year, { note: ev.target.value })} />}</Field>
									<ImageField section="history" label="Foto" value={e?.photo ?? ''} disabled={off} onChange={(photo) => setYear(r.year, { photo })} />
								</li>
							);
						})}
					</ul>
					{years.length ? null : <p className="mt-2 text-sm text-muted-foreground">Belum ada tahun. Tambahkan dulu di Profil, tab Sejarah.</p>}
				</div>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

function VisionEditor() {
	const state = useSection('vision');
	const { draft, set } = state;
	const off = !state.canEdit;
	const { misi } = parseVisionMission(useSettings().visionMission ?? '');
	const count = Math.min(12, Math.max(misi.length, 1));
	const blank = { title: '', photo: '', caption: '', pose: 'cheer' as Pose, friends: [] as Pose[], place: 'garden' as Place, image: '' };
	const photos = draft.style === 'photos';
	const items = Array.from({ length: count }, (_, i) => draft.items[i] ?? blank);
	const setItem = (i: number, patch: Partial<(typeof items)[number]>) => set({ items: items.map((m, x) => (x === i ? { ...m, ...patch } : m)) });
	return (
		<>
			<Preview>{draft.style === 'classic' ? <ClassicNote where="Kelembagaan, tab Visi & Misi" /> : <VisionPreview preview={draft} />}</Preview>
			<EditorCard title="Visi dan misi" description="Tampil di halaman Kelembagaan dan beranda. Kalimatnya diatur di Kelembagaan, tab Visi & Misi.">
				<Choice label="Gaya" value={draft.style} disabled={off} options={[['campus', 'Pemandangan kampus'], ['photos', 'Foto kegiatan'], ['board', 'Mading'], ['tour', 'Keliling kampus'], ['classic', 'Klasik']]} onChange={(style) => set({ style })} />
				<EncoChoice value={draft.enco} disabled={off} onChange={(enco) => set({ enco })} />
				<div className="grid gap-6 lg:grid-cols-2">
					{photos ? <ImageField section="vision" label="Foto besar di belakang visi" hint="Paling bagus foto mendatar minimal 1280 piksel. Kosong memakai foto bawaan." value={draft.cover} disabled={off} onChange={(cover) => set({ cover })} /> : null}
					<Field label="Gaya Enco di samping visi">{(id) => <Select id={id} value={draft.coverPose} disabled={off} options={POSE_OPTIONS} onChange={(coverPose) => set({ coverPose })} />}</Field>
				</div>
				<ol className="space-y-3">
					{items.map((m, i) => (
						<li key={i} className="space-y-3 rounded-lg border p-3">
							<p className="text-sm text-muted-foreground"><b className="text-foreground">Misi {i + 1}.</b> {misi[i] ?? ''}</p>
							<div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
								<Field label="Judul">{(id) => <Input id={id} className="h-11" value={m.title} maxLength={40} placeholder={`Misi ${i + 1}`} disabled={off} onChange={(e) => setItem(i, { title: e.target.value })} />}</Field>
								{photos || draft.style === 'board' ? <Field label="Keterangan foto">{(id) => <Input id={id} className="h-11" value={m.caption} maxLength={60} disabled={off} onChange={(e) => setItem(i, { caption: e.target.value })} />}</Field> : null}
								<Field label="Gaya Enco">{(id) => <Select id={id} value={m.pose} disabled={off} options={POSE_OPTIONS} onChange={(pose) => setItem(i, { pose })} />}</Field>
								{draft.style === 'campus' ? [0, 1].map((k) => (
									<Field key={k} label={`Teman Enco ${k + 1}`}>{(id) => <Select id={id} value={m.friends[k] ?? 'none'} disabled={off} options={POSE_OPTIONS} onChange={(pose) => setItem(i, { friends: [0, 1].map((x) => (x === k ? pose : m.friends[x] ?? 'none')).filter((p) => p !== 'none') })} />}</Field>
								)) : null}
								<Field label="Tempat">{(id) => <Select id={id} value={m.place} disabled={off} options={PLACE_OPTIONS} onChange={(place) => setItem(i, { place })} />}</Field>
							</div>
							{draft.style === 'campus' ? <ImageField section="vision" label="Gambar sendiri" hint="Menggantikan pemandangan tempatnya. Paling bagus 1200 x 1000 piksel, bagian bawahnya tanah supaya Enco berpijak." value={m.image} disabled={off} onChange={(image) => setItem(i, { image })} /> : null}
							{photos || draft.style === 'board' ? <ImageField section="vision" label="Foto kegiatan" value={m.photo} disabled={off} onChange={(photo) => setItem(i, { photo })} /> : null}
						</li>
					))}
				</ol>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

const VIEWS: [UiConfig['team']['views'][number], string][] = [['chart', 'Struktur'], ['building', 'Gedung'], ['cards', 'Kartu per orang'], ['group', 'Foto bersama']];

function TeamEditor() {
	const state = useSection('team');
	const { draft, set } = state;
	const off = !state.canEdit;
	const { labels } = useGroupLabels();
	/** Ruang otomatis tanpa gambar sendiri tidak perlu disimpan */
	const setRoom = (division: string, room: Room | '', image: string, auto: Room) => set({ rooms: [...draft.rooms.filter((r) => r.division !== division), ...(room || image ? [{ division, room: room || auto, image }] : [])] });
	return (
		<>
			<Preview>{draft.style === 'classic' ? <ClassicNote where="Kelembagaan, tab Tampilan" /> : <TeamPreview preview={draft} />}</Preview>
			<EditorCard title="Pengurus" description="Tampil di halaman Kelembagaan dan beranda. Orang, foto, jabatan, dan logo divisi diatur di Kelembagaan, tab Struktur Organisasi.">
				<Choice label="Bentuk yang terbuka lebih dulu" value={draft.style} disabled={off} options={[...VIEWS, ['classic', 'Klasik']]} onChange={(style) => set({ style })} />
				{draft.style === 'classic' ? null : <OrderedChoice title="Bentuk yang bisa dipilih pengunjung" hint="Kalau hanya satu, tombol pilihannya tidak tampil." all={VIEWS} value={draft.views} disabled={off} onChange={(views) => set({ views })} />}
				<div className="grid gap-x-8 lg:grid-cols-2">
					<Toggle label="Logo divisi" checked={draft.logos} disabled={off} onChange={(logos) => set({ logos })} />
					<Toggle label="Pilihan periode" checked={draft.periods} disabled={off} onChange={(periods) => set({ periods })} />
				</div>
				{labels.length ? (
					<div>
						<h3 className="text-[15px] font-medium">Ruang tiap divisi</h3>
						<ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							{labels.map((label, i) => (
								<li key={label} className="space-y-2">
									<Field label={label}>
										{(id) => <Select<Room | ''> id={id} value={draft.rooms.find((r) => r.division === label)?.room ?? ''} disabled={off} options={[['', `Otomatis (${ROOM_LABEL[guessRoom(label, i)]})`], ...ROOMS.map((r) => [r, ROOM_LABEL[r]] as [Room, string])]} onChange={(room) => setRoom(label, room, draft.rooms.find((r) => r.division === label)?.image ?? '', guessRoom(label, i))} />}
									</Field>
									<ImageField section="team" label={`Latar sendiri untuk ${label}`} value={draft.rooms.find((r) => r.division === label)?.image ?? ''} disabled={off} onChange={(image) => setRoom(label, draft.rooms.find((r) => r.division === label)?.room ?? '', image, guessRoom(label, i))} />
								</li>
							))}
						</ul>
					</div>
				) : null}
				<p className="text-sm text-muted-foreground">Foto pengurus paling bagus tanpa latar (PNG tembus pandang), supaya orangnya berdiri di dalam ruang. Foto berlatar tetap tampil sebagai papan foto.</p>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

const PAGE_TITLE: Record<PageArt, string> = { ...PAGE_ART, page_events: 'Event Himpunan', page_works: 'Karya Mahasiswa TI', page_store: 'Encoder Store', page_prodi: 'S1 Teknik Informatika', page_guide: 'Kuliah di Teknik Informatika UIN Malang', page_organization: 'Visi, Misi & Struktur Organisasi', page_communities: 'Semua Komunitas', page_youtube: 'Kanal YouTube' };

function PageEditor({ section }: { section: PageArt }) {
	const state = useSection(section);
	const { draft, set } = state;
	const off = !state.canEdit;
	const plain = draft.style !== 'scene';
	const { config } = useUiConfig();
	return (
		<>
			<Preview>
				<PageBanner name={section.slice(5) as PageSceneName} preview={draft} className="!mb-0">
					<div className="px-4 sm:px-8"><div className="w-banner-body"><p className="mb-2 text-sm text-muted-foreground">Beranda / {PAGE_ART[section]}</p><h2 className="text-[28px] font-bold leading-tight sm:text-[36px]">{PAGE_TITLE[section]}</h2></div></div>
				</PageBanner>
			</Preview>
			<EditorCard title={`Kepala halaman ${PAGE_ART[section]}`} description="Pemandangan di balik judul halaman. Pagi sampai malamnya diatur di Suasana.">
				<Choice label="Gaya" value={draft.style} disabled={off} options={[['scene', 'Bergambar'], ['plain', 'Polos']]} onChange={(style) => set({ style })} />
				<PlaceChoice value={draft.place} disabled={off || plain || !!draft.image} onChange={(place) => set({ place })} />
				<EncoChoice value={draft.enco} always={section === ENCO_ALWAYS} disabled={off || plain || !!draft.image} onChange={(enco) => set({ enco })} />
				{config.mascot.enabled || section === ENCO_ALWAYS ? null : <p className="text-sm text-muted-foreground">Enco sedang dimatikan untuk seluruh situs di Settings, jadi belum tampil di sini.</p>}
				<PoseChoice value={draft.pose} disabled={off || plain || !!draft.image || draft.enco === 'off'} onChange={(pose) => set({ pose })} />
				<ImageField section={section} label="Gambar sendiri" hint="Menggantikan pemandangan kampus. Paling bagus gambar mendatar minimal 1280 piksel." value={draft.image} disabled={off || plain} onChange={(image) => set({ image })} />
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}

export function ArtEditor({ section }: { section: ArtSection }) {
	const { isTenant } = useTenant();
	const key = `${isTenant}-${section}`;
	if (section === 'opening') return <OpeningEditor key={key} />;
	if (section === 'seasons') return <SeasonsEditor key={key} />;
	if (section === 'sky') return <SkyEditor key={key} />;
	if (section === 'guide') return <GuideEditor key={key} />;
	if (section === 'emblem') return <EmblemEditor key={key} />;
	if (section === 'history') return <HistoryEditor key={key} />;
	if (section === 'vision') return <VisionEditor key={key} />;
	if (section === 'team') return <TeamEditor key={key} />;
	return <PageEditor key={key} section={section} />;
}
