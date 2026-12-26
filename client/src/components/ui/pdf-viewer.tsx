import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ExternalLink, Loader2, RotateCw } from 'lucide-react';
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';

const Core = lazy(() => import('./pdf-viewer-core'));

class LoadGuard extends Component<{ onError: () => void; children: ReactNode }> {
	state = { failed: false };
	static getDerivedStateFromError() {
		return { failed: true };
	}
	componentDidCatch() {
		this.props.onError();
	}
	render() {
		return this.state.failed ? null : this.props.children;
	}
}

/**
 * Penampil PDF untuk semua layar. Browser HP tidak bisa menampilkan PDF di dalam halaman, dan layanan
 * penampil dari luar sering menolak, jadi halamannya digambar sendiri di sini.
 * `src` harus alamat di situs ini (atau blob:); berkas dari situs lain lewat /api/prodi/preview.
 */
export function PdfViewer({ src, title, openHref, className }: { src: string; title: string; openHref?: string; className?: string }) {
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	return (
		<div className={cn('h-[70vh] w-full overflow-hidden rounded-md border border-border bg-muted', className)}>
			{failed ? (
				<div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
					<p className="text-sm text-foreground">Dokumen ini belum bisa ditampilkan di sini.</p>
					<div className="flex flex-wrap justify-center gap-2">
						<Button
							type="button"
							variant="outline"
							className="min-h-11"
							onClick={() => {
								setFailed(false);
								setAttempt((n) => n + 1);
							}}>
							<RotateCw className="mr-2 h-4 w-4" aria-hidden /> Coba lagi
						</Button>
						<Button asChild className="min-h-11">
							<a href={openHref || src} target="_blank" rel="noopener noreferrer">
								<ExternalLink className="mr-2 h-4 w-4" aria-hidden /> Buka berkas
							</a>
						</Button>
					</div>
				</div>
			) : (
				<LoadGuard key={`${src}#${attempt}`} onError={() => setFailed(true)}>
					<Suspense
						fallback={
							<div className="grid h-full place-items-center" role="status" aria-label="Memuat dokumen">
								<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden />
							</div>
						}>
						<Core src={src} title={title} onError={() => setFailed(true)} />
					</Suspense>
				</LoadGuard>
			)}
		</div>
	);
}
