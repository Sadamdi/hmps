import { PICK_KIND_LABEL, PICK_KINDS, PICK_REASON_LABEL, PICK_REASONS } from '@shared/mascot-picks';
import { PLAY_KIND_LABEL, PLAY_KINDS } from '@shared/enco-play';
import { MASCOT_ACTIVITIES, MASCOT_PLACEHOLDERS, type MascotActivity } from '@shared/mascot-facts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { logActivity } from '@/lib/activity-logger';
import { useAuth } from '@/lib/auth';
import { apiRequest } from '@/lib/queryClient';
import { useTenant } from '@/lib/tenant-context';
import { cn } from '@/lib/utils';
import {
	defaultUiConfig,
	UI_SECTION_PERMISSION,
	type ArtSection,
	type UiConfig,
	type UiSection,
} from '@shared/ui-config';
import { UI_SECTION_SCHEMAS } from '@shared/ui-config-schema';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { buildGroups, sortPeriods, type OrgDivision, type OrgMember } from './organization';
import { useUiConfig } from './use-ui-config';

const StructurePreview = lazy(async () => {
	await import('./styles');
	return import('./structure');
});

/** Draf satu bagian pengaturan + penyimpanannya. Izin yang sama diperiksa ulang oleh server. */
export function useSection<K extends UiSection>(section: K) {
	const { config, isLoading } = useUiConfig();
	const { hasSpecificPermission } = useAuth();
	const { toast } = useToast();
	const client = useQueryClient();
	const { isTenant } = useTenant();
	const saved = config[section];
	const savedKey = JSON.stringify(saved);
	const [draft, setDraft] = useState<UiConfig[K]>(saved);
	useEffect(() => setDraft(JSON.parse(savedKey)), [savedKey]);

	const check = UI_SECTION_SCHEMAS[section].safeParse(draft);
	const mutation = useMutation({
		mutationFn: async () => (await apiRequest('PUT', `/api/settings/ui/${section}`, draft)).json(),
		onSuccess: async () => {
			await client.invalidateQueries({ queryKey: ['/api/settings'] });
			toast({ title: 'Berhasil disimpan', description: 'Perubahan sudah tampil di situs.' });
			void logActivity({ type: 'settings', action: 'update', title: 'Pengaturan tampilan diperbarui', entityTitle: section });
		},
		onError: (e: Error) => toast({ title: 'Gagal menyimpan', description: e.message || 'Coba lagi.', variant: 'destructive' }),
	});

	return {
		draft,
		set: (patch: Partial<UiConfig[K]>) => setDraft((d) => ({ ...d, ...patch })),
		reset: () => setDraft(defaultUiConfig(isTenant)[section]),
		dirty: JSON.stringify(draft) !== savedKey,
		error: check.success ? '' : check.error.issues[0]?.message || 'Isian belum lengkap',
		canEdit: UI_SECTION_PERMISSION[section].some(hasSpecificPermission),
		save: () => mutation.mutate(),
		saving: mutation.isPending,
		isLoading,
	};
}

export type SectionState = Pick<ReturnType<typeof useSection>, 'dirty' | 'error' | 'canEdit' | 'save' | 'saving' | 'reset'>;

export function SaveBar({ state }: { state: SectionState }) {
	if (!state.canEdit) return <p className="text-sm text-muted-foreground">Akun ini hanya bisa melihat pengaturan ini.</p>;
	return (
		<div className="flex flex-wrap items-center gap-3 border-t pt-4">
			<Button type="button" onClick={state.save} disabled={!state.dirty || !!state.error || state.saving} className="min-h-11">
				{state.saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
				Simpan
			</Button>
			<Button type="button" variant="outline" onClick={state.reset} disabled={state.saving} className="min-h-11">
				<RotateCcw className="mr-2 h-4 w-4" aria-hidden /> Kembalikan ke bawaan
			</Button>
			<p role="status" className={cn('text-sm', state.error ? 'text-destructive' : 'text-muted-foreground')}>
				{state.error || (state.dirty ? 'Ada perubahan yang belum disimpan.' : '')}
			</p>
		</div>
	);
}

export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
	const id = useId();
	return (
		<div className="flex min-h-11 items-center justify-between gap-4 py-1.5">
			<div className="min-w-0">
				<Label htmlFor={id} className="text-[15px]">{label}</Label>
				{hint ? <p id={`${id}-h`} className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
			</div>
			<Switch id={id} aria-describedby={hint ? `${id}-h` : undefined} checked={checked} onCheckedChange={onChange} disabled={disabled} />
		</div>
	);
}

export function Choice<T extends string | number>({ label, hint, value, options, onChange, disabled }: { label: string; hint?: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
	return (
		<fieldset disabled={disabled} className="min-w-0">
			<legend className="text-[15px] font-medium">{label}</legend>
			{hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
			<div className="mt-2 flex flex-wrap gap-2">
				{options.map(([v, text]) => (
					<button
						key={String(v)}
						type="button"
						aria-pressed={v === value}
						onClick={() => onChange(v)}
						className={cn(
							'min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60',
							v === value ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background text-foreground hover:bg-muted',
						)}>
						{text}
					</button>
				))}
			</div>
		</fieldset>
	);
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
	const id = useId();
	return (
		<div className="min-w-0">
			<Label htmlFor={id} className="text-[15px]">{label}</Label>
			<div className="mt-1.5">{children(id)}</div>
			{hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
		</div>
	);
}

/** Naik/turun dengan tombol: bekerja dengan jari, tetikus, dan papan ketik. */
export function MoveButtons({ index, count, label, onMove, disabled }: { index: number; count: number; label: string; onMove: (to: number) => void; disabled?: boolean }) {
	return (
		<span className="flex">
			<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Naikkan ${label}`} disabled={disabled || index === 0} onClick={() => onMove(index - 1)}>
				<ArrowUp className="h-4 w-4" aria-hidden />
			</Button>
			<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Turunkan ${label}`} disabled={disabled || index === count - 1} onClick={() => onMove(index + 1)}>
				<ArrowDown className="h-4 w-4" aria-hidden />
			</Button>
		</span>
	);
}

export function move<T>(items: T[], from: number, to: number): T[] {
	const next = [...items];
	next.splice(to, 0, ...next.splice(from, 1));
	return next;
}

/** Penunjuk ke halaman Ilustrasi dari tab Tampilan. */
function ArtLink({ section, children }: { section: ArtSection; children: ReactNode }) {
	const { basePath } = useTenant();
	return (
		<p className="rounded-lg border bg-muted/50 px-4 py-3 text-sm">
			{children} <Link href={`${basePath || ''}/dashboard/ilustrasi?bagian=${section}`} className="font-semibold text-primary hover:underline">Buka Ilustrasi</Link>
		</p>
	);
}

export function EditorCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">{children}</CardContent>
		</Card>
	);
}

/* ---------- Kelembagaan ---------- */

const VIEWS: [UiConfig['structure']['defaultView'], string][] = [
	['cards', 'Anggota Pengurus (kartu foto)'],
	['chart', 'Struktur Organisasi (bagan)'],
	['list', 'Daftar'],
];

/** Semua kelompok periode terbaru, termasuk yang disembunyikan, agar bisa diurutkan dan ditampilkan lagi. */
export function useGroupLabels() {
	const { slug, isTenant } = useTenant();
	const scope = isTenant && slug ? slug : 'main';
	const { data: periods = [] } = useQuery<string[]>({
		queryKey: [scope, '/api/organization/periods'],
		queryFn: async () => (await apiRequest('GET', '/api/organization/periods')).json(),
	});
	const sorted = sortPeriods(Array.isArray(periods) ? periods : []);
	const period = sorted[0] || '';
	const { data: members = [] } = useQuery<OrgMember[]>({
		queryKey: [scope, '/api/organization/members', period],
		queryFn: async () => (await apiRequest('GET', `/api/organization/members?period=${period}`)).json(),
		enabled: !!period,
	});
	const { data: divisions = [] } = useQuery<OrgDivision[]>({
		queryKey: [scope, '/api/organization/divisions', period],
		queryFn: async () => (await (await apiRequest('GET', `/api/organization/divisions/${period}`)).json()).data,
		enabled: !!period,
	});
	const labels = useMemo(
		() => buildGroups(members, divisions, [], { groupOrder: [], hiddenGroups: [] }).map((g) => g.label),
		[members, divisions],
	);
	return { periods: sorted, labels };
}

export function StructureDisplayEditor() {
	const state = useSection('structure');
	const { draft, set, canEdit } = state;
	const { periods, labels } = useGroupLabels();
	const [showPreview, setShowPreview] = useState(false);
	const off = !canEdit;
	const ordered = [...draft.groupOrder.filter((l) => labels.includes(l)), ...labels.filter((l) => !draft.groupOrder.includes(l))];

	return (
		<div className="space-y-4">
			<ArtLink section="team">Gedung, foto bersama, dan gambar visi misi diatur di halaman Ilustrasi.</ArtLink>
			<EditorCard title="Bentuk tampilan kepengurusan" description="Mengatur cara pengurus ditampilkan di halaman Kelembagaan dan di beranda. Nama, foto, jabatan, dan divisi tetap diatur di tab Struktur Organisasi.">
				<Choice label="Gaya halaman" hint="Dipakai bila ilustrasi Pengurus di halaman Ilustrasi memakai gaya Klasik. Pilihan di bawah hanya berlaku untuk gaya Baru." value={draft.style} disabled={off} options={[['classic', 'Klasik'], ['new', 'Baru']]} onChange={(style) => set({ style })} />
				<Choice label="Bentuk yang dibuka pertama" value={draft.defaultView} disabled={off} options={VIEWS} onChange={(v) => set({ defaultView: v, views: draft.views.includes(v) ? draft.views : [...draft.views, v] })} />
				<fieldset disabled={off}>
					<legend className="text-[15px] font-medium">Bentuk yang bisa dipilih pengunjung</legend>
					{VIEWS.map(([v, text]) => (
						<Toggle key={v} label={text} checked={draft.views.includes(v)} disabled={off || v === draft.defaultView} onChange={(on) => set({ views: on ? [...draft.views, v] : draft.views.filter((x) => x !== v) })} />
					))}
				</fieldset>
				<div className="grid gap-6 lg:grid-cols-2">
					<Choice label="Pembagian divisi" value={draft.grouping} disabled={off} options={[['tabs', 'Satu divisi sekali tampil'], ['stacked', 'Semua berurutan ke bawah']]} onChange={(grouping) => set({ grouping })} />
					<Choice label="Kartu ketua" value={draft.leaderSize} disabled={off} options={[['large', 'Lebih besar'], ['equal', 'Sama besar']]} onChange={(leaderSize) => set({ leaderSize })} />
					<Choice label="Bentuk foto" value={draft.photoShape} disabled={off} options={[['portrait', 'Tegak'], ['square', 'Persegi'], ['round', 'Bulat']]} onChange={(photoShape) => set({ photoShape })} />
					<Choice label="Isi di beranda" value={draft.homeContent} disabled={off} options={[['leaders', 'Ketua dan wakil'], ['heads', 'BPH dan ketua divisi'], ['full', 'Semua']]} onChange={(homeContent) => set({ homeContent })} />
					<Choice label="Kartu per baris di PC" value={draft.columnsDesktop} disabled={off} options={[[3, '3'], [4, '4'], [5, '5'], [6, '6']]} onChange={(columnsDesktop) => set({ columnsDesktop })} />
					<Choice label="Kartu per baris di HP" value={draft.columnsMobile} disabled={off} options={[[1, '1'], [2, '2']]} onChange={(columnsMobile) => set({ columnsMobile })} />
				</div>
				<div className="grid gap-x-8 lg:grid-cols-2">
					<Toggle label="Pilihan periode" checked={draft.showPeriodPicker} disabled={off} onChange={(showPeriodPicker) => set({ showPeriodPicker })} />
					<Toggle label="Pencarian nama" checked={draft.showSearch} disabled={off} onChange={(showSearch) => set({ showSearch })} />
					<Toggle label="Keterangan divisi" checked={draft.showDivisionInfo} disabled={off} onChange={(showDivisionInfo) => set({ showDivisionInfo })} />
					<Toggle label="Warna divisi" hint="Warna diambil dari tab Divisi." checked={draft.useDivisionColors} disabled={off} onChange={(useDivisionColors) => set({ useDivisionColors })} />
				</div>
				<Field label="Periode yang dibuka pertama">
					{(id) => (
						<select id={id} disabled={off} value={draft.defaultPeriod} onChange={(e) => set({ defaultPeriod: e.target.value })} className="h-11 w-full max-w-xs rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm">
							<option value="">Selalu yang terbaru</option>
							{periods.map((p) => <option key={p} value={p}>{p}</option>)}
						</select>
					)}
				</Field>
				{ordered.length ? (
					<div>
						<h3 className="text-[15px] font-medium">Urutan dan divisi yang tampil</h3>
						<ul className="mt-2 divide-y rounded-lg border">
							{ordered.map((label, i) => (
								<li key={label} className="flex items-center gap-2 px-3 py-1">
									<span className="min-w-0 flex-1 text-[15px]">{label}</span>
									<MoveButtons index={i} count={ordered.length} label={label} disabled={off} onMove={(to) => set({ groupOrder: move(ordered, i, to) })} />
									<Switch aria-label={`Tampilkan ${label}`} disabled={off} checked={!draft.hiddenGroups.includes(label)} onCheckedChange={(on) => set({ hiddenGroups: on ? draft.hiddenGroups.filter((l) => l !== label) : [...draft.hiddenGroups, label] })} />
								</li>
							))}
						</ul>
					</div>
				) : null}
				<SaveBar state={state} />
			</EditorCard>
			<Button type="button" variant="outline" className="min-h-11" aria-expanded={showPreview} onClick={() => setShowPreview((v) => !v)}>
				{showPreview ? 'Tutup pratinjau' : 'Lihat pratinjau'}
			</Button>
			{showPreview ? (
				<div className="overflow-hidden rounded-xl border bg-background">
					<Suspense fallback={<p className="p-8 text-center text-muted-foreground">Memuat pratinjau...</p>}>
						<StructurePreview preview={draft} />
					</Suspense>
				</div>
			) : null}
		</div>
	);
}

/* ---------- Profil ---------- */

const PROFILE_LABEL: Record<UiConfig['profile']['sections'][number]['id'], string> = {
	video: 'Video',
	about: 'Tentang Kami',
	story: 'Cerita singkat',
	history: 'Sejarah',
	philosophy: 'Filosofi',
};

export function ProfileDisplayEditor() {
	const state = useSection('profile');
	const { draft, set, canEdit } = state;
	const off = !canEdit;
	const setStory = (i: number, patch: Partial<(typeof draft.stories)[number]>) =>
		set({ stories: draft.stories.map((s, x) => (x === i ? { ...s, ...patch } : s)) });
	return (
		<EditorCard title="Tampilan halaman Profil" description="Mengatur urutan bagian, cerita singkat, dan bentuk sejarah. Isi tiap bagian tetap diatur di tab masing-masing.">
			<ArtLink section="history">Lambang 3D, jalan sejarah, dan kepala halaman diatur di halaman Ilustrasi.</ArtLink>
			<Choice label="Gaya halaman" hint="Klasik memakai halaman sebelum tampilan baru. Pilihan di bawah hanya berlaku untuk gaya Baru." value={draft.style} disabled={off} options={[['classic', 'Klasik'], ['new', 'Baru']]} onChange={(style) => set({ style })} />
			<div>
				<h3 className="text-[15px] font-medium">Urutan bagian</h3>
				<ul className="mt-2 divide-y rounded-lg border">
					{draft.sections.map((s, i) => (
						<li key={s.id} className="flex items-center gap-2 px-3 py-1">
							<span className="min-w-0 flex-1 text-[15px]">{PROFILE_LABEL[s.id]}</span>
							<MoveButtons index={i} count={draft.sections.length} label={PROFILE_LABEL[s.id]} disabled={off} onMove={(to) => set({ sections: move(draft.sections, i, to) })} />
							<Switch aria-label={`Tampilkan ${PROFILE_LABEL[s.id]}`} disabled={off} checked={s.visible} onCheckedChange={(visible) => set({ sections: draft.sections.map((x) => (x.id === s.id ? { ...x, visible } : x)) })} />
						</li>
					))}
				</ul>
			</div>
			<div className="grid gap-6 lg:grid-cols-2">
				<Choice label="Bentuk sejarah" value={draft.historyLayout} disabled={off} options={[['timeline', 'Garis waktu'], ['list', 'Kartu']]} onChange={(historyLayout) => set({ historyLayout })} />
				<Choice label="Urutan sejarah" value={draft.historyOrder} disabled={off} options={[['oldest', 'Dari yang pertama'], ['newest', 'Dari yang terbaru']]} onChange={(historyOrder) => set({ historyOrder })} />
			</div>
			<Toggle label="Tandai divisi baru" hint="Divisi yang pertama kali ada pada tahun itu diberi warna." checked={draft.highlightNewDivisions} disabled={off} onChange={(highlightNewDivisions) => set({ highlightNewDivisions })} />
			<div>
				<h3 className="text-[15px] font-medium">Cerita singkat</h3>
				<p className="text-sm text-muted-foreground">Tonggak penting, misalnya tahun berdiri. Kosongkan bila tidak dipakai.</p>
				<ul className="mt-3 space-y-3">
					{draft.stories.map((s, i) => (
						<li key={i} className="space-y-3 rounded-lg border p-3">
							<div className="flex items-end gap-2">
								<div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[8rem_1fr]">
									<Field label="Tahun">{(id) => <Input id={id} className="h-11" value={s.year} maxLength={20} disabled={off} onChange={(e) => setStory(i, { year: e.target.value })} />}</Field>
									<Field label="Judul">{(id) => <Input id={id} className="h-11" value={s.title} maxLength={120} disabled={off} onChange={(e) => setStory(i, { title: e.target.value })} />}</Field>
								</div>
								<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Hapus cerita ${s.year || i + 1}`} disabled={off} onClick={() => set({ stories: draft.stories.filter((_, x) => x !== i) })}>
									<Trash2 className="h-4 w-4" aria-hidden />
								</Button>
							</div>
							<Field label="Isi">{(id) => <Textarea id={id} value={s.body} maxLength={1200} rows={3} disabled={off} onChange={(e) => setStory(i, { body: e.target.value })} />}</Field>
						</li>
					))}
				</ul>
				<Button type="button" variant="outline" className="mt-3 min-h-11" disabled={off || draft.stories.length >= 12} onClick={() => set({ stories: [...draft.stories, { year: '', title: '', body: '' }] })}>
					<Plus className="mr-2 h-4 w-4" aria-hidden /> Tambah cerita
				</Button>
			</div>
			<SaveBar state={state} />
		</EditorCard>
	);
}

/* ---------- Beranda dan situs ---------- */

export function HeroDisplayEditor() {
	const state = useSection('hero');
	const { draft, set, canEdit } = state;
	const off = !canEdit;
	const setButton = (i: number, patch: Partial<(typeof draft.buttons)[number]>) =>
		set({ buttons: draft.buttons.map((b, x) => (x === i ? { ...b, ...patch } : b)) });
	return (
		<EditorCard title="Hero" description="Nama situs, tagline, dan deskripsi diatur di tab General. Gambar banner dan orang diatur di tab Home Images.">
			<div className="grid gap-6 lg:grid-cols-2">
				<Choice label="Posisi kotak teks di PC" value={draft.textAlign} disabled={off} options={[['left', 'Kiri'], ['center', 'Tengah'], ['right', 'Kanan']]} onChange={(textAlign) => set({ textAlign })} />
				<Field label={`Tinggi kotak teks di PC: ${draft.textTop}%`} hint="Makin kecil, makin ke atas.">
					{(id) => <input id={id} type="range" min={20} max={60} value={draft.textTop} disabled={off} onChange={(e) => set({ textTop: Number(e.target.value) })} className="h-11 w-full accent-[hsl(var(--primary))]" />}
				</Field>
				<Field label={`Jeda ganti gambar di HP: ${draft.slideSeconds} detik`}>
					{(id) => <input id={id} type="range" min={2} max={15} value={draft.slideSeconds} disabled={off} onChange={(e) => set({ slideSeconds: Number(e.target.value) })} className="h-11 w-full accent-[hsl(var(--primary))]" />}
				</Field>
			</div>
			<div className="grid gap-x-8 lg:grid-cols-2">
				<Toggle label="Animasi pembuka di PC" checked={draft.intro} disabled={off} onChange={(intro) => set({ intro })} />
				<Toggle label="Tagline" checked={draft.showTagline} disabled={off} onChange={(showTagline) => set({ showTagline })} />
				<Toggle label="Deskripsi" checked={draft.showDescription} disabled={off} onChange={(showDescription) => set({ showDescription })} />
				<Toggle label="Angka anggota, berita, media di HP" checked={draft.showStats} disabled={off} onChange={(showStats) => set({ showStats })} />
				<Toggle label="Petunjuk Scroll" checked={draft.showScrollHint} disabled={off} onChange={(showScrollHint) => set({ showScrollHint })} />
			</div>
			<div>
				<h3 className="text-[15px] font-medium">Tombol</h3>
				<p className="text-sm text-muted-foreground">Tujuan bisa bagian beranda (#about, #berita), halaman (/events), atau alamat https.</p>
				<ul className="mt-3 space-y-3">
					{draft.buttons.map((b, i) => (
						<li key={i} className="space-y-3 rounded-lg border p-3">
							<div className="grid gap-3 md:grid-cols-3">
								<Field label="Tulisan">{(id) => <Input id={id} className="h-11" value={b.label} maxLength={40} disabled={off} onChange={(e) => setButton(i, { label: e.target.value })} />}</Field>
								<Field label="Tulisan di HP" hint="Kosong = sama.">{(id) => <Input id={id} className="h-11" value={b.mobileLabel} maxLength={40} disabled={off} onChange={(e) => setButton(i, { mobileLabel: e.target.value })} />}</Field>
								<Field label="Tujuan">{(id) => <Input id={id} className="h-11" value={b.href} maxLength={300} disabled={off} onChange={(e) => setButton(i, { href: e.target.value })} />}</Field>
							</div>
							<div className="flex items-center justify-between">
								<Toggle label="Tampilkan" checked={b.visible} disabled={off} onChange={(visible) => setButton(i, { visible })} />
								<span className="flex">
									<MoveButtons index={i} count={draft.buttons.length} label={b.label || `tombol ${i + 1}`} disabled={off} onMove={(to) => set({ buttons: move(draft.buttons, i, to) })} />
									<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Hapus ${b.label || `tombol ${i + 1}`}`} disabled={off} onClick={() => set({ buttons: draft.buttons.filter((_, x) => x !== i) })}>
										<Trash2 className="h-4 w-4" aria-hidden />
									</Button>
								</span>
							</div>
						</li>
					))}
				</ul>
				<Button type="button" variant="outline" className="mt-3 min-h-11" disabled={off || draft.buttons.length >= 3} onClick={() => set({ buttons: [...draft.buttons, { label: '', mobileLabel: '', href: '/', visible: true }] })}>
					<Plus className="mr-2 h-4 w-4" aria-hidden /> Tambah tombol
				</Button>
			</div>
			<SaveBar state={state} />
		</EditorCard>
	);
}

export function VersionEditor() {
	const state = useSection('display');
	return (
		<EditorCard title="Versi tampilan" description="Tampilan lama tetap tersimpan. Pindah versi tidak mengubah isi situs, dan bisa dikembalikan kapan saja.">
			<Choice
				label="Tampilan yang dipakai"
				value={state.draft.version}
				disabled={!state.canEdit}
				options={[['classic', 'Lama untuk semua'], ['preview', 'Baru hanya untuk pengurus yang masuk'], ['new', 'Baru untuk semua']]}
				onChange={(version) => state.set({ version })}
			/>
			<SaveBar state={state} />
		</EditorCard>
	);
}

const MASCOT_TOPICS: [keyof UiConfig['mascot']['messages'], string, string][] = [
	['greetings', 'Sapaan saat ditekan', ''],
	['general', 'Umum', 'Dipakai di beranda dan halaman yang tidak punya kalimat sendiri.'],
	['news', 'Berita', ''],
	['gallery', 'Galeri', ''],
	['store', 'Encoder Store', ''],
	['works', 'Karya Mahasiswa', ''],
	['events', 'Event', ''],
	['campus', 'Prodi', ''],
	['organization', 'Profil dan Kelembagaan', ''],
	['dashboard', 'Dashboard', ''],
];

const SCENE_TOPICS: [UiConfig['mascot']['scenes'][number]['topic'], string][] = [['all', 'Semua halaman'], ...MASCOT_TOPICS.flatMap(([topic, label]) => (topic === 'greetings' ? [] : [[topic, label] as [typeof topic, string]]))];
const MascotScenesEditor = lazy(() => import('./mascot-scenes-editor').then((m) => ({ default: m.MascotScenesEditor })));

const ACTIVITY_LABEL: Record<MascotActivity, [label: string, hint: string]> = {
	walk: ['Berjalan', 'Pindah tempat, melompat ke kartu, dan naik papan luncur.'],
	sit: ['Duduk santai', 'Duduk, minum, dan melihat sekeliling.'],
	dance: ['Menari dan olahraga', 'Joget, berputar, senam, dan mengibarkan bendera.'],
	play: ['Bermain', 'Memainkan bola dan memeriksa halaman dengan kaca pembesar.'],
	work: ['Bekerja', 'Membaca, memotret, mengetik, atau mengangkat barang sesuai halamannya.'],
	talk: ['Berbicara', 'Mengucapkan kalimat di bawah, bercerita dari isi halaman, dan menyebut hari penting.'],
	news: ['Mengabarkan isi situs', 'Mengangkat papan atau megafon berisi berita, event, karya, dan tugas terbaru.'],
	sleep: ['Tidur', 'Tertidur saat halaman lama tidak disentuh.'],
};

/** Satu baris = satu kalimat. Baris kosong dibuang saat fokus pindah, supaya Enter tetap bisa dipakai saat mengetik. */
function SentenceField({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
	const [text, setText] = useState(value.join('\n'));
	const key = value.join('\n');
	useEffect(() => setText(key), [key]);
	const clean = (raw: string) => raw.split('\n').map((s) => s.trim()).filter(Boolean);
	return (
		<Field label={label} hint={hint}>
			{(id) => <Textarea id={id} rows={3} value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} onBlur={() => onChange(clean(text))} />}
		</Field>
	);
}

export function MascotEditor() {
	const state = useSection('mascot');
	const { draft, set, canEdit } = state;
	const off = !canEdit;
	const quiet = off || !draft.enabled;
	return (
		<EditorCard title="Enco" description="Maskot yang berjalan di halaman. Berlaku di tampilan baru. Pengunjung bisa menyembunyikannya sendiri.">
			<div className="grid gap-x-8 lg:grid-cols-2">
				<Toggle label="Tampilkan Enco" checked={draft.enabled} disabled={off} onChange={(enabled) => set({ enabled })} />
				<Toggle label="Berbicara sendiri" hint="Bila mati, Enco hanya bicara saat ditekan." checked={draft.speech} disabled={quiet} onChange={(speech) => set({ speech })} />
				<Toggle label="Tampil di HP" checked={draft.showOnMobile} disabled={quiet} onChange={(showOnMobile) => set({ showOnMobile })} />
				<Toggle label="Tampil di dashboard" checked={draft.showInDashboard} disabled={quiet} onChange={(showInDashboard) => set({ showInDashboard })} />
			</div>
			<div className="grid gap-6 lg:grid-cols-3">
				<Choice label="Perilaku" value={draft.behavior} disabled={quiet} options={[['free', 'Jalan-jalan'], ['still', 'Diam di tempat']]} onChange={(behavior) => set({ behavior })} />
				<Choice label="Ukuran" value={draft.size} disabled={quiet} options={[['small', 'Kecil'], ['medium', 'Sedang'], ['large', 'Besar']]} onChange={(size) => set({ size })} />
				<Choice label="Gaya" value={draft.look} disabled={quiet} options={[['smooth', 'Halus'], ['pixel', 'Piksel']]} onChange={(look) => set({ look })} />
			</div>
			<Choice
				label="Semangat"
				value={draft.energy}
				disabled={quiet || draft.behavior === 'still'}
				options={[['calm', 'Tenang'], ['normal', 'Biasa'], ['lively', 'Lincah']]}
				onChange={(energy) => set({ energy })}
			/>
			<div>
				<h3 className="text-[15px] font-medium">Yang boleh dilakukan Enco</h3>
				<div className="mt-2 grid gap-x-8 lg:grid-cols-2">
					{MASCOT_ACTIVITIES.map((id) => (
						<Toggle
							key={id}
							label={ACTIVITY_LABEL[id][0]}
							hint={ACTIVITY_LABEL[id][1]}
							checked={draft.activities.includes(id)}
							disabled={quiet || draft.behavior === 'still'}
							onChange={(on) => set({ activities: MASCOT_ACTIVITIES.filter((a) => (a === id ? on : draft.activities.includes(a))) })}
						/>
					))}
					<Toggle label="Menanggapi pengunjung" hint="Ikut bereaksi atas puluhan kejadian: menyukai, menyaring, memutar video, mengunggah berkas, menggulir cepat, dan lainnya." checked={draft.reacts} disabled={quiet} onChange={(reacts) => set({ reacts })} />
				</div>
			</div>
			<div>
				<h3 className="text-[15px] font-medium">Saat Enco ditekan</h3>
				<p className="text-sm text-muted-foreground">Bermain: Enco mengajak ngobrol, main tebakan, atau kejar-kejaran, berbeda di tiap halaman. Tombol chat tetap ada di pojok kanan bawah.</p>
				<div className="mt-3">
					<Choice label="Yang terjadi" value={draft.play.tap} disabled={quiet} options={[['play', 'Bermain'], ['chat', 'Membuka chat']]} onChange={(tap) => set({ play: { ...draft.play, tap } })} />
				</div>
				<div className="mt-3 grid gap-x-8 lg:grid-cols-2">
					{PLAY_KINDS.map((id) => (
						<Toggle
							key={id}
							label={PLAY_KIND_LABEL[id][0]}
							hint={PLAY_KIND_LABEL[id][1]}
							checked={draft.play.kinds.includes(id)}
							disabled={quiet || draft.play.tap !== 'play'}
							onChange={(on) => set({ play: { ...draft.play, kinds: PLAY_KINDS.filter((k) => (k === id ? on : draft.play.kinds.includes(k))) } })}
						/>
					))}
				</div>
			</div>
			<div>
				<h3 className="text-[15px] font-medium">Rekomendasi</h3>
				<p className="text-sm text-muted-foreground">Enco menawarkan isi situs sesuai yang pernah dibuka tiap pengunjung. Catatan minatnya hanya ada di perangkat pengunjung.</p>
				<div className="mt-2 grid gap-x-8 lg:grid-cols-2">
					<Toggle label="Tawarkan isi situs" checked={draft.suggest.enabled} disabled={quiet || !draft.speech} onChange={(enabled) => set({ suggest: { ...draft.suggest, enabled } })} />
					<Toggle label="Beri saran di dashboard" hint="Sesuai izin tiap pengurus: draf, event yang dekat, stok habis, isi yang sedang ramai." checked={draft.suggest.dashboard} disabled={quiet || !draft.speech} onChange={(dashboard) => set({ suggest: { ...draft.suggest, dashboard } })} />
				</div>
				<div className="mt-3">
					<Choice label="Seberapa sering" value={draft.suggest.pace} disabled={quiet || !draft.speech} options={[['rare', 'Jarang'], ['normal', 'Biasa'], ['often', 'Sering']]} onChange={(pace) => set({ suggest: { ...draft.suggest, pace } })} />
				</div>
				<div className="mt-3 grid gap-x-8 lg:grid-cols-2">
					{PICK_KINDS.map((id) => (
						<Toggle key={id} label={PICK_KIND_LABEL[id]} checked={draft.suggest.kinds.includes(id)} disabled={quiet || !draft.suggest.enabled} onChange={(on) => set({ suggest: { ...draft.suggest, kinds: PICK_KINDS.filter((k) => (k === id ? on : draft.suggest.kinds.includes(k))) } })} />
					))}
					{PICK_REASONS.map((id) => (
						<Toggle key={id} label={PICK_REASON_LABEL[id][0]} hint={PICK_REASON_LABEL[id][1]} checked={draft.suggest.reasons.includes(id)} disabled={quiet || !draft.suggest.enabled} onChange={(on) => set({ suggest: { ...draft.suggest, reasons: PICK_REASONS.filter((k) => (k === id ? on : draft.suggest.reasons.includes(k))) } })} />
					))}
				</div>
			</div>
			<div>
				<h3 className="text-[15px] font-medium">Kalimat Enco</h3>
				<p className="text-sm text-muted-foreground">Satu baris satu kalimat, paling banyak 12 kalimat dan 120 huruf per kalimat.</p>
				<details className="mt-2 text-sm text-muted-foreground">
					<summary className="min-h-8 cursor-pointer font-medium text-foreground">Penanda yang diisi otomatis</summary>
					<dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
						{MASCOT_PLACEHOLDERS.map(([key, text]) => (
							<div key={key} className="contents">
								<dt><code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{`{${key}}`}</code></dt>
								<dd>{text}</dd>
							</div>
						))}
					</dl>
					<p className="mt-2">Kalimat yang datanya belum ada dilewati.</p>
				</details>
				<div className="mt-3 grid gap-4 lg:grid-cols-2">
					{MASCOT_TOPICS.map(([topic, label, hint]) => (
						<SentenceField key={topic} label={label} hint={hint} value={draft.messages[topic]} disabled={quiet} onChange={(v) => set({ messages: { ...draft.messages, [topic]: v } })} />
					))}
				</div>
			</div>
			<Suspense fallback={null}>
				<MascotScenesEditor value={draft.scenes} topics={SCENE_TOPICS} disabled={quiet} onChange={(scenes) => set({ scenes })} />
			</Suspense>
			<SaveBar state={state} />
		</EditorCard>
	);
}

export function MaintenanceEditor() {
	const state = useSection('maintenance');
	const { basePath } = useTenant();
	const { draft, set, canEdit } = state;
	return (
		<EditorCard title="Halaman maintenance" description="Dilihat pengunjung di semua halaman saat Maintenance Mode menyala. Pengurus yang sudah masuk tetap bisa membuka situs.">
			<Field label="Judul">{(id) => <Input id={id} className="h-11" value={draft.title} maxLength={60} disabled={!canEdit} onChange={(e) => set({ title: e.target.value })} />}</Field>
			<Field label="Keterangan">{(id) => <Textarea id={id} rows={2} value={draft.text} maxLength={200} disabled={!canEdit} onChange={(e) => set({ text: e.target.value })} />}</Field>
			<Toggle label="Game lari Enco" hint="Pengunjung bisa bermain sambil menunggu." checked={draft.game} disabled={!canEdit} onChange={(game) => set({ game })} />
			<Button asChild variant="outline" className="h-11 w-fit">
				<a href={`${basePath || ''}/?pratinjau=maintenance`} target="_blank" rel="noreferrer">Coba halamannya</a>
			</Button>
			<SaveBar state={state} />
		</EditorCard>
	);
}

export function DecorEditor() {
	const state = useSection('decor');
	const { draft, set, canEdit } = state;
	return (
		<EditorCard title="Hiasan kampus dan menu" description="Berlaku di tampilan baru.">
			<div className="grid gap-x-8 lg:grid-cols-2">
				<Toggle label="Gedung kampus di judul bagian" checked={draft.campusHeadings} disabled={!canEdit} onChange={(campusHeadings) => set({ campusHeadings })} />
				<Toggle label="Siluet kampus di footer" checked={draft.campusFooter} disabled={!canEdit} onChange={(campusFooter) => set({ campusFooter })} />
				<Toggle label="Nama menu di tombol melayang" hint="Untuk menu HP gaya tombol melayang. Bila mati, hanya ikonnya yang tampil." checked={draft.menuLabels} disabled={!canEdit} onChange={(menuLabels) => set({ menuLabels })} />
				<Toggle label="Tombol cari di header" hint="Mencari berita, event, galeri, karya, dan produk." checked={draft.search} disabled={!canEdit} onChange={(search) => set({ search })} />
			</div>
			<SaveBar state={state} />
		</EditorCard>
	);
}
