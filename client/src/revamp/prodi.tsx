import { Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';

const slugOf = (url?: string) => url?.replace(/\/+$/, '').split('/').pop() || '';

type Person = { name: string; position?: string; knowledgeGroup?: string; photoUrl?: string; profileUrl?: string };

function PersonTile({ person }: { person: Person }) {
	const slug = slugOf(person.profileUrl);
	const body = (
		<>
			<span className="ui-photo is-portrait">
				<Users aria-hidden className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" />
				{person.photoUrl ? (
					<img
						src={person.photoUrl}
						alt=""
						loading="lazy"
						decoding="async"
						onError={(e) => {
							e.currentTarget.style.visibility = 'hidden';
						}}
					/>
				) : null}
			</span>
			<h3 className="mt-2.5 text-[15px] font-semibold leading-snug text-foreground">{person.name}</h3>
			{person.position || person.knowledgeGroup ? (
				<span className="mt-0.5 block text-[13px] leading-5 text-muted-foreground">{person.position || person.knowledgeGroup}</span>
			) : null}
		</>
	);
	return slug ? (
		<Link href={`/prodi/dosen/${slug}`} className="ui-photo-card group">
			{body}
		</Link>
	) : (
		<div className="ui-photo-card">{body}</div>
	);
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
	return (
		<section aria-label={title}>
			<div className="mb-4">
				<h2 className="text-xl font-bold text-foreground">{title}</h2>
				{note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
			</div>
			{children}
		</section>
	);
}

const PEOPLE_GRID = 'grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5';

export function LecturerGallery({ data }: { data: { headAndSecretary?: Person[]; groups?: { name: string; lecturers?: Person[] }[]; staff?: Person[] } }) {
	const groups = [
		{ name: 'Ketua & Sekretaris Jurusan', people: data.headAndSecretary ?? [], note: undefined },
		...(data.groups ?? []).map((g) => ({ name: g.name, people: g.lecturers ?? [], note: `${g.lecturers?.length ?? 0} dosen` })),
		{ name: 'Staff', people: data.staff ?? [], note: undefined },
	].filter((g) => g.people.length > 0);
	return (
		<div className="space-y-12">
			{groups.map((g) => (
				<Group key={g.name} title={g.name} note={g.note}>
					<ul className={PEOPLE_GRID}>
						{g.people.map((p, i) => (
							<li key={`${p.name}-${i}`}>
								<PersonTile person={p} />
							</li>
						))}
					</ul>
				</Group>
			))}
		</div>
	);
}

type Subject = { code?: string; name: string; sks?: string | number; rpsUrl?: string };

/** Semua semester sekaligus, tanpa membuka tab satu per satu. */
export function SemesterCards({ semesters }: { semesters: { semester: number | string; totalSks?: string | number; subjects?: Subject[] }[] }) {
	return (
		<div className="grid gap-4 md:grid-cols-2">
			{semesters.map((s) => (
				<section key={s.semester} className="ui-card p-4 sm:p-5" aria-label={`Semester ${s.semester}`}>
					<div className="mb-2 flex items-baseline justify-between gap-3">
						<h3 className="text-lg font-bold text-foreground">Semester {s.semester}</h3>
						{s.totalSks ? <span className="text-sm text-muted-foreground">{s.totalSks} SKS</span> : null}
					</div>
					<ul className="divide-y divide-border">
						{(s.subjects ?? []).map((sub, i) => {
							const slug = slugOf(sub.rpsUrl);
							const row = (
								<>
									<span className="min-w-0 flex-1">
										<span className="block font-medium leading-snug">{sub.name}</span>
										{sub.code ? <span className="block text-[13px] text-muted-foreground">{sub.code}</span> : null}
									</span>
									<span className="shrink-0 text-sm text-muted-foreground">{sub.sks} SKS</span>
								</>
							);
							return (
								<li key={`${sub.code}-${i}`}>
									{slug ? (
										<Link href={`/prodi/curriculum/${slug}`} className="ui-subject is-link">
											{row}
										</Link>
									) : (
										<div className="ui-subject">{row}</div>
									)}
								</li>
							);
						})}
					</ul>
				</section>
			))}
		</div>
	);
}
