import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ProdiPortalLink, ProdiStudentGuide } from '@shared/prodi-student-hub';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

type GuideStep = NonNullable<ProdiStudentGuide['steps']>[number];

const GROUPS: { value: NonNullable<ProdiPortalLink['group']>; label: string }[] = [
	{ value: 'daily', label: 'Portal harian' },
	{ value: 'maba', label: "Maba / Ma'had" },
	{ value: 'graduate', label: 'Menjelang lulus' },
	{ value: 'research', label: 'Riset' },
];

const swap = <T,>(list: T[], a: number, b: number) => {
	const next = [...list];
	[next[a], next[b]] = [next[b], next[a]];
	return next;
};

function Rows<T>({ items, canEdit, name, onChange, blank, children }: { items: T[]; canEdit: boolean; name: string; onChange: (next: T[]) => void; blank: () => T; children: (item: T, set: (patch: Partial<T>) => void) => ReactNode }) {
	return (
		<div className="space-y-3">
			{items.map((item, i) => (
				<div key={i} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-start">
					<div className="min-w-0 flex-1 space-y-2">{children(item, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))))}</div>
					{canEdit ? (
						<div className="flex gap-1">
							<Button type="button" size="icon" variant="ghost" aria-label={`Naikkan ${name} ${i + 1}`} disabled={!i} onClick={() => onChange(swap(items, i, i - 1))}><ArrowUp className="h-4 w-4" /></Button>
							<Button type="button" size="icon" variant="ghost" aria-label={`Turunkan ${name} ${i + 1}`} disabled={i === items.length - 1} onClick={() => onChange(swap(items, i, i + 1))}><ArrowDown className="h-4 w-4" /></Button>
							<Button type="button" size="icon" variant="ghost" aria-label={`Hapus ${name} ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
						</div>
					) : null}
				</div>
			))}
			{canEdit ? <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, blank()])}><Plus className="mr-1 h-4 w-4" /> Tambah {name}</Button> : null}
		</div>
	);
}

function Reset({ custom, canEdit, onReset }: { custom: boolean; canEdit: boolean; onReset: () => void }) {
	if (!custom) return <p className="text-sm text-muted-foreground">Memakai daftar bawaan. Begitu diubah, daftar ini jadi milikmu dan tidak ditimpa pembaruan.</p>;
	return canEdit ? <Button type="button" variant="ghost" size="sm" onClick={onReset}><RotateCcw className="mr-1 h-4 w-4" /> Kembali ke daftar bawaan</Button> : null;
}

export function PortalEditor({ items, custom, canEdit, onChange, onReset }: { items: ProdiPortalLink[]; custom: boolean; canEdit: boolean; onChange: (next: ProdiPortalLink[]) => void; onReset: () => void }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Tautan portal ({items.length})</CardTitle>
				<CardDescription>Tampil di tab Portal halaman Prodi.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<Reset custom={custom} canEdit={canEdit} onReset={onReset} />
				<Rows<ProdiPortalLink> items={items} canEdit={canEdit} name="portal" onChange={onChange} blank={(): ProdiPortalLink => ({ label: '', url: 'https://', desc: '', group: 'daily' })}>
					{(p, set) => (
						<div className="grid gap-2 sm:grid-cols-2">
							<Input aria-label="Nama portal" placeholder="Nama" disabled={!canEdit} value={p.label} onChange={(e) => set({ label: e.target.value })} />
							<Input aria-label="Alamat portal" placeholder="https://" disabled={!canEdit} value={p.url} onChange={(e) => set({ url: e.target.value })} />
							<Input aria-label="Keterangan portal" placeholder="Keterangan singkat" disabled={!canEdit} value={p.desc} onChange={(e) => set({ desc: e.target.value })} />
							<select aria-label="Kelompok portal" className="h-10 rounded-md border bg-background px-2 text-sm" disabled={!canEdit} value={p.group || 'daily'} onChange={(e) => set({ group: e.target.value as ProdiPortalLink['group'] })}>
								{GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
							</select>
						</div>
					)}
				</Rows>
			</CardContent>
		</Card>
	);
}

export function StudentGuideEditor({ items, custom, canEdit, onChange, onReset }: { items: ProdiStudentGuide[]; custom: boolean; canEdit: boolean; onChange: (next: ProdiStudentGuide[]) => void; onReset: () => void }) {
	const set = (i: number, patch: Partial<ProdiStudentGuide>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
	const lines = (v: string) => v.split('\n');
	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">Panduan mahasiswa ({items.length})</CardTitle>
				<CardDescription>Panduan KKM tampil di tab KKM, sisanya di tab Portal.</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<Reset custom={custom} canEdit={canEdit} onReset={onReset} />
				{items.map((g, i) => (
					<details key={g.id || i} className="rounded-lg border">
						<summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 font-medium">{g.title || 'Panduan baru'}</summary>
						<div className="space-y-4 border-t p-4">
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1"><Label htmlFor={`g-t-${i}`}>Judul</Label><Input id={`g-t-${i}`} disabled={!canEdit} value={g.title} onChange={(e) => set(i, { title: e.target.value })} /></div>
								<div className="space-y-1"><Label htmlFor={`g-a-${i}`}>Untuk siapa</Label><Input id={`g-a-${i}`} disabled={!canEdit} value={g.audience || ''} onChange={(e) => set(i, { audience: e.target.value })} /></div>
							</div>
							<div className="space-y-1"><Label htmlFor={`g-s-${i}`}>Penjelasan</Label><Textarea id={`g-s-${i}`} rows={3} disabled={!canEdit} value={g.summary} onChange={(e) => set(i, { summary: e.target.value })} /></div>
							<div className="space-y-2">
								<p className="text-sm font-medium">Langkah</p>
								<Rows<GuideStep> items={g.steps || []} canEdit={canEdit} name="langkah" onChange={(steps) => set(i, { steps: steps.map((s, n) => ({ ...s, order: n + 1 })) })} blank={(): GuideStep => ({ order: (g.steps?.length || 0) + 1, title: '', body: '' })}>
									{(s, put) => (
										<>
											<Input aria-label="Judul langkah" placeholder="Judul langkah" disabled={!canEdit} value={s.title} onChange={(e) => put({ title: e.target.value })} />
											<Textarea aria-label="Isi langkah" placeholder="Isi langkah" rows={2} disabled={!canEdit} value={s.body} onChange={(e) => put({ body: e.target.value })} />
											<div className="grid gap-2 sm:grid-cols-2">
												<Input aria-label="Tulisan tautan" placeholder="Tulisan tautan (opsional)" disabled={!canEdit} value={s.ctaLabel || ''} onChange={(e) => put({ ctaLabel: e.target.value })} />
												<Input aria-label="Alamat tautan" placeholder="https:// atau /halaman" disabled={!canEdit} value={s.ctaUrl || ''} onChange={(e) => put({ ctaUrl: e.target.value })} />
											</div>
										</>
									)}
								</Rows>
							</div>
							<div className="space-y-2">
								<p className="text-sm font-medium">Tautan</p>
								<Rows items={g.links || []} canEdit={canEdit} name="tautan" onChange={(links) => set(i, { links })} blank={() => ({ label: '', url: 'https://' })}>
									{(l, put) => (
										<div className="grid gap-2 sm:grid-cols-2">
											<Input aria-label="Nama tautan" placeholder="Nama" disabled={!canEdit} value={l.label} onChange={(e) => put({ label: e.target.value })} />
											<Input aria-label="Alamat tautan" placeholder="https://" disabled={!canEdit} value={l.url} onChange={(e) => put({ url: e.target.value })} />
										</div>
									)}
								</Rows>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1"><Label htmlFor={`g-p-${i}`}>Tips, satu per baris</Label><Textarea id={`g-p-${i}`} rows={4} disabled={!canEdit} value={(g.tips || []).join('\n')} onChange={(e) => set(i, { tips: lines(e.target.value) })} /></div>
								<div className="space-y-1"><Label htmlFor={`g-w-${i}`}>Peringatan, satu per baris</Label><Textarea id={`g-w-${i}`} rows={4} disabled={!canEdit} value={(g.warnings || []).join('\n')} onChange={(e) => set(i, { warnings: lines(e.target.value) })} /></div>
							</div>
							{canEdit ? <Button type="button" variant="outline" size="sm" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="mr-1 h-4 w-4 text-destructive" /> Hapus panduan ini</Button> : null}
						</div>
					</details>
				))}
				{canEdit ? <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, { id: `panduan-${Date.now()}`, title: '', summary: '' }])}><Plus className="mr-1 h-4 w-4" /> Tambah panduan</Button> : null}
			</CardContent>
		</Card>
	);
}
