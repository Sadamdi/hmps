import { Button } from '@/components/ui/button';
import { KARYA_PATHS, type KaryaStudentAccount } from '@/hooks/use-karya';
import { BellRing, Check, ExternalLink, Eye, LogOut, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import encoCheer from './mascot/still-cheer.webp';
import encoHello from './mascot/still.webp';
import { useUiConfig } from './use-ui-config';

/** Sapaan dashboard mahasiswa: satu aksi utama, sisanya tombol biasa. */
export function StudentHero({
	student,
	line,
	cheer,
	onNotifications,
	onLogout,
}: {
	student: KaryaStudentAccount;
	line: string;
	cheer: boolean;
	onNotifications: () => void;
	onLogout: () => void;
}) {
	const { config } = useUiConfig();
	return (
		<section className="ui-card ui-student-hero">
			<div className="min-w-0 flex-1">
				<h1 className="break-words text-[26px] font-bold leading-tight text-foreground sm:text-[32px]">
					Halo, {student.name.split(' ')[0] || 'Mahasiswa'}
				</h1>
				<p className="mt-1.5 text-[15px] leading-6 text-muted-foreground">{line}</p>
				<p className="break-all text-[13px] leading-6 text-muted-foreground">{student.email}</p>
				<div className="mt-4 flex flex-wrap gap-2">
					<Button asChild className="ui-press h-11 rounded-[10px] px-4">
						<Link href={KARYA_PATHS.newProject}>
							<Plus className="mr-2 h-4 w-4" /> Karya baru
						</Link>
					</Button>
					<Button asChild variant="outline" className="ui-press h-11 rounded-[10px] px-4">
						<Link href={KARYA_PATHS.profilePreview}>
							<Eye className="mr-2 h-4 w-4" /> Pratinjau profil
						</Link>
					</Button>
					<Button asChild variant="ghost" className="ui-press h-11 rounded-[10px] px-3">
						<Link href={KARYA_PATHS.student(student.username)}>
							<ExternalLink className="mr-2 h-4 w-4" /> Profil publik
						</Link>
					</Button>
					<Button variant="ghost" onClick={onNotifications} className="ui-press h-11 rounded-[10px] px-3">
						<BellRing className="mr-2 h-4 w-4" /> Notifikasi
					</Button>
					<Button variant="ghost" onClick={onLogout} className="ui-press h-11 rounded-[10px] px-3">
						<LogOut className="mr-2 h-4 w-4" /> Keluar
					</Button>
				</div>
			</div>
			{config.mascot.enabled ? (
				<img
					src={cheer ? encoCheer : encoHello}
					alt=""
					width={cheer ? 300 : 265}
					height={cheer ? 448 : 420}
					draggable={false}
					className="ui-student-enco"
				/>
			) : null}
		</section>
	);
}

export function StatStrip({ items }: { items: { label: string; value: number | null }[] }) {
	return (
		<dl className="ui-card ui-stat-strip">
			{items.map((s) => (
				<div key={s.label}>
					<dt>{s.label}</dt>
					<dd>{s.value === null ? <span className="text-muted-foreground">…</span> : s.value.toLocaleString('id-ID')}</dd>
				</div>
			))}
		</dl>
	);
}

export function SidePanel({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="ui-card p-4" aria-label={title}>
			<h3 className="mb-2 text-[15px] font-bold text-foreground">{title}</h3>
			{children}
		</section>
	);
}

/** Isian profil yang membuat halaman publik terlihat lengkap; hilang setelah semuanya terisi. */
export function ProfileChecklist({ student, onOpen }: { student: KaryaStudentAccount; onOpen: () => void }) {
	const items = [
		{ label: 'Foto', done: !!student.avatarUrl },
		{ label: 'Headline', done: !!student.headline },
		{ label: 'Bio', done: !!student.bio },
		{ label: 'Skill', done: student.skills.length > 0 },
		{ label: 'Tautan', done: Object.values(student.social || {}).some(Boolean) },
	];
	if (items.every((i) => i.done)) return null;
	return (
		<SidePanel title="Lengkapi profil">
			<ul className="space-y-1.5 text-[15px]">
				{items.map((i) => (
					<li key={i.label} className={i.done ? 'flex items-center gap-2.5 text-muted-foreground' : 'flex items-center gap-2.5 text-foreground'}>
						<span aria-hidden className={i.done ? 'ui-check is-done' : 'ui-check'}>
							{i.done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
						</span>
						{i.label}
						<span className="sr-only">{i.done ? 'sudah diisi' : 'belum diisi'}</span>
					</li>
				))}
			</ul>
			<Button type="button" variant="outline" onClick={onOpen} className="ui-press mt-3 h-11 w-full rounded-[10px]">
				Lengkapi profil
			</Button>
		</SidePanel>
	);
}
