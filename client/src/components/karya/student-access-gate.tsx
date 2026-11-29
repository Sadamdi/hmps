import { KaryaPublicLayout } from '@/components/karya/karya-public-layout';
import { Button } from '@/components/ui/button';
import { ContentSkeleton } from '@/components/ui/content-skeleton';
import { KARYA_PATHS, refreshStudent } from '@/hooks/use-karya';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { KARYA_ADMIN_CONTACT } from '@shared/karya';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';

type Access = { state: string; email?: string; name?: string; linked?: { key: string; email: string } };

const COPY: Record<string, { title: string; body: string }> = {
	staff: { title: 'Karya TI memakai akun email kampus', body: 'Anda sedang masuk sebagai pengurus, sedangkan Karya TI memakai akun mahasiswa. Masuk atau daftar dengan email NIM@student.uin-malang.ac.id. Akun pengurus Anda tidak berubah.' },
	exists: { title: 'Anda sudah punya akun Karya TI', body: 'Email ini sudah terdaftar di Karya TI dengan password yang berbeda dari akun Store. Masuk dengan Google kampus, password Karya, atau atur ulang lewat "Lupa password".' },
	not_uin: { title: 'Karya TI khusus email kampus', body: 'Anda sedang masuk dengan akun pembeli yang memakai email biasa. Untuk memajang karya, daftar atau masuk dengan email NIM@student.uin-malang.ac.id. Akun pembeli Anda tetap aktif.' },
	not_ti: { title: 'Khusus mahasiswa Teknik Informatika', body: 'Email kampus Anda bukan NIM Teknik Informatika. Bila Anda mahasiswa TI dan ini keliru, hubungi administrator.' },
	blocked: { title: 'Akun Karya TI tidak aktif', body: 'Akun Karya TI untuk email ini diblokir atau ditangguhkan. Hubungi administrator.' },
	closed: { title: 'Pendaftaran Karya TI sedang ditutup', body: 'Akun Karya baru belum bisa dibuat. Coba lagi nanti.' },
	opted_out: { title: 'Akun Karya TI pernah dihapus', body: 'Anda pernah menghapus akun Karya TI. Aktifkan lagi untuk membuat akun baru dengan email yang sama.' },
	disabled: { title: 'Karya TI sedang dinonaktifkan', body: 'Fitur ini dimatikan sementara oleh administrator.' },
	unverified: { title: 'Verifikasi email dulu', body: 'Verifikasi email akun Anda, lalu buka halaman ini lagi.' },
};

function AccessNotice({ access, onActivate, onSwitch, busy, error }: { access: Access; onActivate: () => void; onSwitch: () => void; busy: boolean; error: string }) {
	const copy = COPY[access.state] || COPY.blocked;
	const canSignIn = access.state === 'exists' || access.state === 'not_uin' || access.state === 'staff';
	return (
		<KaryaPublicLayout noindex title="Ruang Mahasiswa | Karya TI">
			<div className="mx-auto w-full max-w-xl px-4 py-14 sm:py-20">
				<div className="rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
					<h1 className="text-xl font-bold text-foreground sm:text-2xl">{copy.title}</h1>
					{access.email ? <p className="mt-2 break-all text-sm text-muted-foreground">Masuk sebagai {access.state === 'staff' ? 'pengurus' : 'pembeli'}: {access.email}</p> : null}
					<p className="mt-4 text-sm leading-relaxed text-foreground">{copy.body}</p>
					{error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
					<div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
						{access.state === 'opted_out' ? (
							<Button onClick={onActivate} disabled={busy}>
								{busy ? 'Mengaktifkan…' : 'Aktifkan lagi'}
							</Button>
						) : null}
						{access.linked ? (
							<Button onClick={onSwitch} disabled={busy} className="h-auto whitespace-normal break-all">
								{busy ? 'Membuka…' : `Buka Karya terhubung (${access.linked.email})`}
							</Button>
						) : null}
						{canSignIn ? (
							<Button asChild variant={access.linked ? 'outline' : 'default'}>
								<Link href={KARYA_PATHS.login}>{access.state === 'exists' ? 'Masuk ke akun Karya' : 'Masuk dengan email kampus'}</Link>
							</Button>
						) : null}
						{access.state === 'not_uin' || access.state === 'staff' ? (
							<Button asChild variant="outline">
								<Link href="/ruang-mahasiswa/daftar">Daftar mahasiswa TI</Link>
							</Button>
						) : null}
						<Button asChild variant="ghost">
							<Link href={KARYA_PATHS.home}>Kembali ke Karya</Link>
						</Button>
					</div>
					<p className="mt-5 text-xs text-muted-foreground">
						Butuh bantuan? Hubungi {KARYA_ADMIN_CONTACT}
					</p>
				</div>
			</div>
		</KaryaPublicLayout>
	);
}

/**
 * Pengganti pengalihan langsung ke /login pada halaman mahasiswa. Tamu tetap ke login; pembeli yang sudah masuk
 * mendapat akun Karya otomatis (email kampus TI) atau layar berisi alasan dan langkah, sehingga tidak berputar.
 * Mengembalikan elemen untuk ditampilkan, atau null bila tidak ada yang perlu ditampilkan.
 */
export function useStudentGate(needed: boolean, next: string): ReactNode {
	const [, navigate] = useLocation();
	const { data: access } = useQuery<Access>({
		queryKey: ['karya-access'],
		enabled: needed,
		staleTime: 0,
		queryFn: async () => {
			const res = await fetch('/api/karya/auth/access', { credentials: 'include' });
			if (!res.ok) return { state: 'guest' };
			return (await res.json())?.data ?? { state: 'guest' };
		},
	});
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const tried = useRef(false);

	const activate = async (reactivate: boolean) => {
		setBusy(true);
		setError('');
		try {
			await apiRequest('POST', '/api/karya/auth/from-buyer', { reactivate });
			refreshStudent();
		} catch {
			setError('Belum berhasil mengaktifkan akun. Muat ulang halaman lalu coba lagi.');
		} finally {
			setBusy(false);
			queryClient.removeQueries({ queryKey: ['karya-access'] });
		}
	};

	/** Pindah ke akun Karya yang sudah diintegrasikan. */
	const openLinked = async () => {
		if (!access?.linked) return;
		setBusy(true);
		setError('');
		try {
			await apiRequest('POST', '/api/account/switch', { key: access.linked.key });
			refreshStudent();
		} catch {
			setError('Akun terhubung belum bisa dibuka. Masuk dengan email kampus.');
		} finally {
			setBusy(false);
			queryClient.removeQueries({ queryKey: ['karya-access'] });
		}
	};

	useEffect(() => {
		if (!needed || !access) return;
		if (access.state === 'guest') navigate(`/login?next=${encodeURIComponent(next)}`);
		// Satu kali saja per kunjungan: kegagalan tidak boleh mengulang tanpa henti
		else if (access.state === 'ready' && !tried.current) {
			tried.current = true;
			void activate(false);
		} else if (access.linked && !tried.current) {
			// Akun Karya sudah terintegrasi → buka langsung
			tried.current = true;
			void openLinked();
		}
	}, [needed, access, next, navigate]);

	if (!needed || !access || access.state === 'guest') return null;
	if (access.state === 'ready') {
		return (
			<KaryaPublicLayout noindex title="Ruang Mahasiswa | Karya TI">
				<div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
					<p role="status" className="mb-4 text-sm text-muted-foreground">{error || 'Menyiapkan akun Karya TI Anda…'}</p>
					<ContentSkeleton variant="list" />
				</div>
			</KaryaPublicLayout>
		);
	}
	return <AccessNotice access={access} onActivate={() => void activate(true)} onSwitch={() => void openLinked()} busy={busy} error={error} />;
}
