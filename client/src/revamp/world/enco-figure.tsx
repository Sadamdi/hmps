import type { EncoMode } from '@shared/world';
import { useEffect, useRef, useState } from 'react';
import { POSE_IMAGE, POSE_MOVE, type VisiblePose } from './poses';

/** Pengunjung tidak meminta gerak dikurangi dan tidak sedang menghemat kuota. */
export function mayMove() {
	const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
	return !matchMedia('(prefers-reduced-motion: reduce)').matches && !link?.saveData && !/2g/.test(link?.effectiveType ?? '');
}

const pageLoaded = () => (document.readyState === 'complete' ? Promise.resolve() : new Promise<void>((done) => window.addEventListener('load', () => done(), { once: true })));

/** Unduh gambar bergeraknya setelah halaman selesai dimuat; gagal berarti tetap memakai gambar diam. */
export async function loadMove(pose: VisiblePose) {
	await pageLoaded();
	const image = new Image();
	image.src = POSE_MOVE[pose];
	await image.decode();
	return image.src;
}

/** Enco di dalam ilustrasi. Bergerak hanya selama terlihat di layar. */
export function EncoFigure({ pose, mode = 'move', className, eager }: { pose: VisiblePose; mode?: EncoMode; className?: string; /** Terlihat sejak halaman dibuka */ eager?: boolean }) {
	const box = useRef<HTMLImageElement>(null);
	const [moving, setMoving] = useState<VisiblePose | null>(null);
	useEffect(() => {
		const el = box.current;
		if (!el || mode !== 'move' || !mayMove()) return setMoving(null);
		let seen = false;
		const watch = new IntersectionObserver(([entry]) => {
			seen = entry.isIntersecting;
			if (!seen) return setMoving(null);
			loadMove(pose).then(() => seen && setMoving(pose), () => undefined);
		});
		watch.observe(el);
		return () => {
			seen = false;
			watch.disconnect();
		};
	}, [pose, mode]);
	if (mode === 'off') return null;
	return <img ref={box} src={moving === pose ? POSE_MOVE[pose] : POSE_IMAGE[pose]} alt="" height={440} loading={eager ? undefined : 'lazy'} decoding="async" draggable={false} className={className} />;
}
