import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { applyGuideConfig, buildProdiGuide, guideBlockDefaults, orderGuideBlocks, PRODI_GUIDE_PATH, type GuideBlockConfig } from '@shared/prodi-guide';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { lazy, useMemo } from 'react';
import { EditorCard, Field, move, MoveButtons, SaveBar, Toggle, useSection } from '../editors';
import { EncoChoice, ImageField, PLACE_OPTIONS, POSE_OPTIONS, Preview, Select } from './art-editors';

const GuidePreview = lazy(() => import('./guide'));

/** Isi panduan calon mahasiswa. Isian kosong memakai kalimat otomatis dari data prodi, yang tampil samar di kolomnya. */
export default function GuideEditor() {
	const state = useSection('guide');
	const { draft, set } = state;
	const off = !state.canEdit;
	const { data: prodi } = useQuery<unknown>({ queryKey: ['/api/prodi'] });
	const { data: communities } = useQuery<{ slug: string; name: string }[]>({ queryKey: ['/api/communities'] });
	const auto = useMemo(() => buildProdiGuide(prodi, Array.isArray(communities) ? communities : []), [prodi, communities]);
	const guide = useMemo(() => applyGuideConfig(auto, draft), [auto, draft]);
	const blocks = orderGuideBlocks(auto.blocks, draft.blocks);
	const all = blocks.map((b) => b.config);
	const setBlock = (id: string, patch: Partial<GuideBlockConfig>) => set({ blocks: all.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
	const add = () => {
		let n = 1;
		while (all.some((b) => b.id === `tambahan-${n}`)) n++;
		set({ blocks: [...all, { ...guideBlockDefaults(`tambahan-${n}`), heading: 'Bagian baru' }] });
	};

	return (
		<>
			<Preview>
				<div className="max-h-[640px] overflow-y-auto p-4 sm:p-6">
					<GuidePreview stats={guide.stats} intro={guide.intro} sections={guide.sections} />
				</div>
			</Preview>
			<EditorCard title="Isi panduan calon mahasiswa" description="Kolom yang dikosongkan memakai kalimat otomatis dari data prodi. Perubahan juga terbaca mesin pencari.">
				<EncoChoice value={draft.enco} disabled={off} onChange={(enco) => set({ enco })} />
				<a href={PRODI_GUIDE_PATH} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline">Buka halamannya <ExternalLink className="h-4 w-4" aria-hidden /></a>
				<div className="grid gap-4 lg:grid-cols-2">
					<Field label="Judul halaman">{(id) => <Input id={id} className="h-11" value={draft.title} maxLength={120} placeholder="Kuliah di Teknik Informatika UIN Malang" disabled={off} onChange={(e) => set({ title: e.target.value })} />}</Field>
					<Field label="Keterangan di bawah judul">{(id) => <Input id={id} className="h-11" value={draft.line} maxLength={240} placeholder="S1 Teknik Informatika, UIN Maulana Malik Ibrahim Malang." disabled={off} onChange={(e) => set({ line: e.target.value })} />}</Field>
				</div>
				<Field label="Pembuka">{(id) => <Textarea id={id} rows={3} value={draft.intro} maxLength={700} placeholder={auto.intro} disabled={off} onChange={(e) => set({ intro: e.target.value })} />}</Field>

				<div>
					<h3 className="text-[15px] font-medium">Angka di atas</h3>
					<div className="mt-1 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
						{auto.stats.map((s) => <Toggle key={s.label} label={`${s.label}: ${s.value}`} checked={!draft.hiddenFacts.includes(s.label)} disabled={off} onChange={(on) => set({ hiddenFacts: on ? draft.hiddenFacts.filter((x) => x !== s.label) : [...draft.hiddenFacts, s.label] })} />)}
					</div>
					<ul className="mt-2 space-y-2">
						{draft.facts.map((f, i) => {
							const put = (patch: Partial<typeof f>) => set({ facts: draft.facts.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
							return (
								<li key={i} className="grid grid-cols-[1fr_1.6fr_44px] items-end gap-2">
									<Field label="Angka">{(id) => <Input id={id} className="h-11" value={f.value} maxLength={24} disabled={off} onChange={(e) => put({ value: e.target.value })} />}</Field>
									<Field label="Keterangan">{(id) => <Input id={id} className="h-11" value={f.label} maxLength={60} disabled={off} onChange={(e) => put({ label: e.target.value })} />}</Field>
									<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Hapus angka ${f.label || i + 1}`} disabled={off} onClick={() => set({ facts: draft.facts.filter((_, k) => k !== i) })}><Trash2 className="h-4 w-4" aria-hidden /></Button>
								</li>
							);
						})}
					</ul>
					{draft.facts.length < 6 ? <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={off} onClick={() => set({ facts: [...draft.facts, { value: '', label: '' }] })}><Plus className="mr-2 h-4 w-4" aria-hidden /> Tambah angka</Button> : null}
				</div>

				<div>
					<h3 className="text-[15px] font-medium">Bagian</h3>
					<ul className="mt-2 space-y-2">
						{blocks.map(({ auto: a, config: b }, i) => {
							const name = b.heading || a?.heading || (a ? b.id : 'Bagian tanpa judul');
							return (
								<li key={b.id} className="rounded-lg border">
									<details>
										<summary className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
											<span className="min-w-0 flex-1 text-[15px] font-medium">{name}</span>
											{b.visible ? null : <span className="text-sm text-muted-foreground">Disembunyikan</span>}
											{!a && b.visible && !b.id.startsWith('tambahan-') ? <span className="text-sm text-muted-foreground">Datanya kosong</span> : null}
										</summary>
										<div className="space-y-4 border-t p-3">
											<div className="flex flex-wrap items-center justify-between gap-2">
												<Toggle label="Tampilkan" checked={b.visible} disabled={off} onChange={(visible) => setBlock(b.id, { visible })} />
												<MoveButtons index={i} count={blocks.length} label={name} disabled={off} onMove={(to) => set({ blocks: move(all, i, to) })} />
											</div>
											<Field label="Judul">{(id) => <Input id={id} className="h-11" value={b.heading} maxLength={140} placeholder={a?.heading} disabled={off} onChange={(e) => setBlock(b.id, { heading: e.target.value })} />}</Field>
											<Field label="Isi" hint="Pisahkan paragraf dengan baris baru.">{(id) => <Textarea id={id} rows={5} value={b.text} maxLength={3000} placeholder={a?.paras.join('\n')} disabled={off} onChange={(e) => setBlock(b.id, { text: e.target.value })} />}</Field>
											<Field label="Butir" hint="Satu baris satu butir.">
												{(id) => <Textarea id={id} rows={4} defaultValue={b.items.join('\n')} placeholder={a?.items?.join('\n')} disabled={off} onChange={(e) => setBlock(b.id, { items: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40) })} />}
											</Field>
											<div>
												<h4 className="text-[15px] font-medium">Tautan tambahan</h4>
												{a?.links.length ? <p className="text-sm text-muted-foreground">Sudah otomatis: {a.links.map((l) => l.label).join(', ')}.</p> : null}
												<ul className="mt-2 space-y-2">
													{b.links.map((l, k) => {
														const put = (patch: Partial<typeof l>) => setBlock(b.id, { links: b.links.map((x, y) => (y === k ? { ...x, ...patch } : x)) });
														return (
															<li key={k} className="grid grid-cols-[minmax(0,1fr)_44px] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_44px]">
																<Field label="Tulisan">{(id) => <Input id={id} className="h-11" value={l.label} maxLength={80} disabled={off} onChange={(e) => put({ label: e.target.value })} />}</Field>
																<div className="order-last col-span-2 sm:order-none sm:col-span-1"><Field label="Alamat">{(id) => <Input id={id} className="h-11" value={l.href} maxLength={300} placeholder="https:// atau /berita" disabled={off} onChange={(e) => put({ href: e.target.value })} />}</Field></div>
																<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Hapus tautan ${l.label || k + 1}`} disabled={off} onClick={() => setBlock(b.id, { links: b.links.filter((_, y) => y !== k) })}><Trash2 className="h-4 w-4" aria-hidden /></Button>
															</li>
														);
													})}
												</ul>
												{b.links.length < 8 ? <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={off} onClick={() => setBlock(b.id, { links: [...b.links, { label: '', href: '' }] })}><Plus className="mr-2 h-4 w-4" aria-hidden /> Tambah tautan</Button> : null}
											</div>
											<div className="grid gap-4 md:grid-cols-2">
												<Field label="Tempat">{(id) => <Select id={id} value={b.place} disabled={off || !!b.image} options={PLACE_OPTIONS} onChange={(place) => setBlock(b.id, { place })} />}</Field>
												<Field label="Gaya Enco">{(id) => <Select id={id} value={b.pose} disabled={off || !!b.image || draft.enco === 'off'} options={POSE_OPTIONS} onChange={(pose) => setBlock(b.id, { pose })} />}</Field>
											</div>
											<ImageField section="guide" label="Gambar sendiri" hint="Menggantikan pemandangan kampus di bagian ini." value={b.image} disabled={off} onChange={(image) => setBlock(b.id, { image })} />
											{b.id.startsWith('tambahan-') ? <Button type="button" variant="outline" className="min-h-11 text-destructive" disabled={off} onClick={() => set({ blocks: all.filter((x) => x.id !== b.id) })}><Trash2 className="mr-2 h-4 w-4" aria-hidden /> Hapus bagian</Button> : null}
										</div>
									</details>
								</li>
							);
						})}
					</ul>
					{blocks.length < 24 ? <Button type="button" variant="outline" className="mt-3 min-h-11" disabled={off} onClick={add}><Plus className="mr-2 h-4 w-4" aria-hidden /> Tambah bagian</Button> : null}
				</div>
				<SaveBar state={state} />
			</EditorCard>
		</>
	);
}
