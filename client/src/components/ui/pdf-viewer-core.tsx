import { Loader2, Minus, Plus } from 'lucide-react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
import { useEffect, useRef, useState } from 'react';

/** Safari di HP menolak kanvas di atas sekitar 16 juta piksel, jadi halaman besar digambar sedikit lebih kecil. */
const MAX_CANVAS_PIXELS = 12_000_000;
const ZOOMS = [1, 1.5, 2, 3];

type PageSize = { width: number; height: number };

function PdfPage({ doc, number, width, fallback, root }: { doc: PDFDocumentProxy; number: number; width: number; fallback: PageSize; root: HTMLElement | null }) {
	const box = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const [near, setNear] = useState(false);
	const [size, setSize] = useState(fallback);
	const [failed, setFailed] = useState(false);
	const [drawn, setDrawn] = useState(false);

	useEffect(() => {
		if (!box.current) return;
		const watcher = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root, rootMargin: '600px 0px' });
		watcher.observe(box.current);
		return () => watcher.disconnect();
	}, [root]);

	useEffect(() => {
		const target = canvas.current;
		if (!near || !target || !width) return;
		let task: RenderTask | null = null;
		let cancelled = false;
		(async () => {
			const page = await doc.getPage(number);
			if (cancelled) return;
			const natural = page.getViewport({ scale: 1 });
			setSize({ width: natural.width, height: natural.height });
			const scale = width / natural.width;
			const sharp = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_CANVAS_PIXELS / (width * natural.height * scale)));
			const viewport = page.getViewport({ scale: scale * sharp });
			target.width = Math.floor(viewport.width);
			target.height = Math.floor(viewport.height);
			task = page.render({ canvasContext: target.getContext('2d')!, viewport });
			await task.promise;
			if (cancelled) return;
			setFailed(false);
			setDrawn(true);
		})().catch((error) => {
			if (!cancelled && error?.name !== 'RenderingCancelledException') setFailed(true);
		});
		return () => {
			cancelled = true;
			setDrawn(false);
			task?.cancel();
			// Memori kanvas dilepas begitu halaman jauh dari layar
			target.width = 0;
			target.height = 0;
		};
	}, [doc, number, near, width]);

	return (
		<div ref={box} data-page={number} className="relative mx-auto bg-white shadow-sm" style={{ width, height: (width * size.height) / size.width }}>
			<canvas ref={canvas} role="img" aria-label={`Halaman ${number}`} className="block h-full w-full" />
			{near && !drawn && !failed && <Loader2 className="absolute left-1/2 top-24 -ml-3 h-6 w-6 animate-spin text-slate-500" aria-hidden />}
			{failed && <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-slate-700">Halaman {number} gagal ditampilkan.</p>}
		</div>
	);
}

export default function PdfViewerCore({ src, title, onError }: { src: string; title: string; onError: () => void }) {
	const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
	const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
	const [first, setFirst] = useState<PageSize>({ width: 595, height: 842 });
	const [progress, setProgress] = useState(0);
	const [width, setWidth] = useState(0);
	const [zoom, setZoom] = useState(0);
	const [current, setCurrent] = useState(1);
	const report = useRef(onError);
	report.current = onError;

	useEffect(() => {
		setDoc(null);
		setProgress(0);
		setCurrent(1);
		let cancelled = false;
		const port = new PdfWorker();
		GlobalWorkerOptions.workerPort = port;
		const loading = getDocument({ url: src, isEvalSupported: false, withCredentials: true });
		loading.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
			if (!cancelled && total) setProgress(Math.min(99, Math.round((loaded / total) * 100)));
		};
		loading.promise
			.then(async (loaded) => {
				const view = (await loaded.getPage(1)).getViewport({ scale: 1 });
				if (cancelled) return;
				setFirst({ width: view.width, height: view.height });
				setDoc(loaded);
			})
			.catch(() => {
				if (!cancelled) report.current();
			});
		return () => {
			cancelled = true;
			void loading.destroy().catch(() => undefined).finally(() => port.terminate());
		};
	}, [src]);

	useEffect(() => {
		if (!scroller) return;
		const watcher = new ResizeObserver(() => setWidth(Math.max(0, scroller.clientWidth - 16)));
		watcher.observe(scroller);
		return () => watcher.disconnect();
	}, [scroller]);

	const onScroll = () => {
		if (!scroller) return;
		const middle = scroller.getBoundingClientRect().top + scroller.clientHeight / 2;
		const pages = Array.from(scroller.querySelectorAll<HTMLElement>('[data-page]'));
		for (const page of pages) {
			if (page.getBoundingClientRect().bottom >= middle) return setCurrent(Number(page.dataset.page));
		}
	};

	/** Titik tengah yang sedang dibaca tetap di tengah setelah ukurannya berubah. */
	const changeZoom = (next: number) => {
		if (!scroller) return;
		const ratio = ZOOMS[next] / ZOOMS[zoom];
		const x = (scroller.scrollLeft + scroller.clientWidth / 2) * ratio - scroller.clientWidth / 2;
		const y = (scroller.scrollTop + scroller.clientHeight / 2) * ratio - scroller.clientHeight / 2;
		setZoom(next);
		requestAnimationFrame(() => scroller.scrollTo(x, y));
	};

	const button = 'grid h-11 w-11 place-items-center rounded-md text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40';
	return (
		<div className="flex h-full min-h-0 w-full flex-col">
			<div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
				<p className="px-1 text-sm text-muted-foreground" aria-live="polite">
					{doc ? `Halaman ${current} dari ${doc.numPages}` : 'Memuat dokumen'}
				</p>
				<div className="flex items-center">
					<button type="button" className={button} aria-label="Perkecil" disabled={!doc || zoom === 0} onClick={() => changeZoom(zoom - 1)}>
						<Minus className="h-4 w-4" aria-hidden />
					</button>
					<span className="w-12 text-center text-sm tabular-nums text-muted-foreground">{ZOOMS[zoom] * 100}%</span>
					<button type="button" className={button} aria-label="Perbesar" disabled={!doc || zoom === ZOOMS.length - 1} onClick={() => changeZoom(zoom + 1)}>
						<Plus className="h-4 w-4" aria-hidden />
					</button>
				</div>
			</div>
			<div ref={setScroller} onScroll={onScroll} tabIndex={0} role="document" aria-label={title} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-muted p-2">
				{doc && width > 0 ? (
					<div className="flex w-max min-w-full flex-col gap-2">
						{Array.from({ length: doc.numPages }, (_, i) => (
							<PdfPage key={i} doc={doc} number={i + 1} width={width * ZOOMS[zoom]} fallback={first} root={scroller} />
						))}
					</div>
				) : (
					<div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
						<Loader2 className="h-6 w-6 animate-spin" aria-hidden />
						{progress ? `Memuat ${progress}%` : 'Memuat dokumen…'}
					</div>
				)}
			</div>
		</div>
	);
}
