import { useQuery } from '@tanstack/react-query';

type LinkIssue = 'gone' | 'restricted';

/** Tautan prodi yang menurut pemeriksaan berkala server sudah terhapus atau dikunci pemiliknya. */
export function useProdiLinkIssues(): Record<string, LinkIssue> {
	const { data } = useQuery<Record<string, LinkIssue>>({
		queryKey: ['/api/prodi/link-status'],
		queryFn: async () => {
			const res = await fetch('/api/prodi/link-status');
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return (await res.json()).data ?? {};
		},
		staleTime: 10 * 60_000,
		retry: false,
	});
	return data ?? {};
}

const TEXT: Record<LinkIssue | 'unreachable', { label: string; title: string }> = {
	gone: { label: 'Sudah dihapus', title: 'Berkas ini sudah dihapus di situs sumbernya' },
	unreachable: { label: 'Alamat sedang tidak aktif', title: 'Alamat ini tidak ditemukan saat terakhir diperiksa' },
	restricted: { label: 'Perlu izin', title: 'Pemilik berkas membatasi akses. Coba masuk dengan akun Google kampus.' },
};

export function LinkIssueNote({ issue }: { issue: LinkIssue | 'unreachable' }) {
	return (
		<span className="text-[13px] text-muted-foreground" title={TEXT[issue].title}>
			{TEXT[issue].label}
		</span>
	);
}
