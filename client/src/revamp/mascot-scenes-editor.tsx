import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ENCO_GAIT_LABEL, ENCO_GAITS, ENCO_MOVE_IDS, encoMove, type EncoGait, type EncoMoveId } from '@shared/enco-moves';
import type { UiConfig } from '@shared/ui-config';
import { Dices, Play, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Field, move, MoveButtons, Toggle } from './editors';
import { sceneFromSteps } from './mascot/scenes';
import { useMascotState } from './mascot/state';

type Scene = UiConfig['mascot']['scenes'][number];
type Topic = Scene['topic'];

const SELECT = 'h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:text-sm';
const MOVES = [...ENCO_MOVE_IDS].sort((a, b) => encoMove(a).label.localeCompare(encoMove(b).label, 'id'));
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const randomSteps = (): Scene['steps'] => Array.from({ length: 3 }, () => ({ move: pick(ENCO_MOVE_IDS), text: '' }));

/** Adegan buatan pengurus: urutan gerakan dan kalimat, untuk semua halaman atau satu jenis halaman saja. */
export function MascotScenesEditor({ value, topics, disabled, onChange }: { value: Scene[]; topics: [Topic, string][]; disabled: boolean; onChange: (scenes: Scene[]) => void }) {
	const { phase } = useMascotState();
	const [open, setOpen] = useState<number | null>(null);
	const set = (i: number, patch: Partial<Scene>) => onChange(value.map((s, k) => (k === i ? { ...s, ...patch } : s)));
	const setStep = (i: number, j: number, patch: Partial<Scene['steps'][number]>) => set(i, { steps: value[i].steps.map((s, k) => (k === j ? { ...s, ...patch } : s)) });
	const play = (scene: Scene) => window.dispatchEvent(new CustomEvent('hmps:enco-scene', { detail: sceneFromSteps(scene, { speech: true, corner: false }) }));
	return (
		<div>
			<h3 className="text-[15px] font-medium">Adegan buatan sendiri</h3>
			<p className="text-sm text-muted-foreground">Enco sudah merangkai adegannya sendiri dari isi halaman. Di sini Anda bisa menambah yang khusus, misalnya untuk menyambut acara.</p>
			<ul className="mt-3 space-y-3">
				{value.map((scene, i) => (
					<li key={i} className="rounded-lg border">
						<div className="flex flex-wrap items-center gap-2 p-2 pl-4">
							<button type="button" className="min-h-11 min-w-0 flex-1 truncate text-left text-[15px] font-medium" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
								{scene.title || 'Adegan tanpa nama'}
								{scene.enabled ? null : <span className="ml-2 text-sm font-normal text-muted-foreground">(mati)</span>}
							</button>
							<Button type="button" variant="outline" className="min-h-11 gap-2" disabled={phase !== 'live'} onClick={() => play(scene)}>
								<Play className="h-4 w-4" aria-hidden /> Coba
							</Button>
							<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Hapus adegan ${scene.title}`} disabled={disabled} onClick={() => { setOpen(null); onChange(value.filter((_, k) => k !== i)); }}>
								<X className="h-4 w-4" aria-hidden />
							</Button>
						</div>
						{open === i ? (
							<div className="space-y-4 border-t p-4">
								<Toggle label="Dipakai" checked={scene.enabled} disabled={disabled} onChange={(enabled) => set(i, { enabled })} />
								<div className="grid gap-4 md:grid-cols-3">
									<Field label="Nama">{(id) => <Input id={id} className="h-11" value={scene.title} maxLength={60} disabled={disabled} onChange={(e) => set(i, { title: e.target.value })} />}</Field>
									<Field label="Muncul di">
										{(id) => (
											<select id={id} className={SELECT} value={scene.topic} disabled={disabled} onChange={(e) => set(i, { topic: e.target.value as Topic })}>
												{topics.map(([topic, label]) => <option key={topic} value={topic}>{label}</option>)}
											</select>
										)}
									</Field>
									<Field label="Awalnya">
										{(id) => (
											<select id={id} className={SELECT} value={scene.gait} disabled={disabled} onChange={(e) => set(i, { gait: e.target.value as EncoGait })}>
												{ENCO_GAITS.map((g) => <option key={g} value={g}>{ENCO_GAIT_LABEL[g]}</option>)}
											</select>
										)}
									</Field>
								</div>
								<ol className="space-y-3">
									{scene.steps.map((s, j) => (
										<li key={j} className="grid items-end gap-2 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
											<Field label={`Gerakan ${j + 1}`}>
												{(id) => (
													<select id={id} className={SELECT} value={s.move} disabled={disabled} onChange={(e) => setStep(i, j, { move: e.target.value as EncoMoveId })}>
														{MOVES.map((m) => <option key={m} value={m}>{encoMove(m).label}</option>)}
													</select>
												)}
											</Field>
											<Field label="Kalimat (boleh kosong)">{(id) => <Input id={id} className="h-11" value={s.text} maxLength={120} disabled={disabled} onChange={(e) => setStep(i, j, { text: e.target.value })} />}</Field>
											<span className="flex">
												<MoveButtons index={j} count={scene.steps.length} label={`gerakan ${j + 1}`} disabled={disabled} onMove={(to) => set(i, { steps: move(scene.steps, j, to) })} />
												<Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={`Hapus gerakan ${j + 1}`} disabled={disabled || scene.steps.length === 1} onClick={() => set(i, { steps: scene.steps.filter((_, k) => k !== j) })}>
													<X className="h-4 w-4" aria-hidden />
												</Button>
											</span>
										</li>
									))}
								</ol>
								<div className="flex flex-wrap gap-2">
									<Button type="button" variant="outline" className="min-h-11 gap-2" disabled={disabled || scene.steps.length >= 6} onClick={() => set(i, { steps: [...scene.steps, { move: 'wave', text: '' }] })}>
										<Plus className="h-4 w-4" aria-hidden /> Tambah gerakan
									</Button>
									<Button type="button" variant="ghost" className="min-h-11 gap-2" disabled={disabled} onClick={() => set(i, { steps: randomSteps() })}>
										<Dices className="h-4 w-4" aria-hidden /> Acak gerakannya
									</Button>
								</div>
							</div>
						) : null}
					</li>
				))}
			</ul>
			<Button
				type="button"
				variant="outline"
				className="mt-3 min-h-11 gap-2"
				disabled={disabled || value.length >= 40}
				onClick={() => {
					onChange([...value, { title: `Adegan ${value.length + 1}`, topic: 'all', gait: 'stay', enabled: true, steps: randomSteps() }]);
					setOpen(value.length);
				}}>
				<Plus className="h-4 w-4" aria-hidden /> Tambah adegan
			</Button>
			{phase !== 'live' && value.length ? <p className="mt-2 text-sm text-muted-foreground">Tombol Coba menyala setelah Enco tampil di halaman ini.</p> : null}
		</div>
	);
}
