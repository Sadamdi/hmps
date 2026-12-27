import { cn } from '@/lib/utils';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let open = 0;
let unlock: (() => void) | undefined;

/** Halaman di belakang jendela berhenti: tidak bergulir, tidak bisa ditekan, tidak dibaca pembaca layar. */
function holdPage() {
	if (open++) return;
	const html = document.documentElement;
	const root = document.getElementById('root');
	const before = { overflow: html.style.overflow, padding: html.style.paddingRight };
	const bar = window.innerWidth - html.clientWidth;
	html.style.overflow = 'hidden';
	if (bar > 0) html.style.paddingRight = `${bar}px`;
	root?.setAttribute('inert', '');
	unlock = () => {
		html.style.overflow = before.overflow;
		html.style.paddingRight = before.padding;
		root?.removeAttribute('inert');
	};
}
function releasePage() {
	if (--open) return;
	unlock?.();
	unlock = undefined;
}

/**
 * Jendela di atas seluruh halaman, termasuk header, tombol melayang, dan Enco. Dipasang di `body`, jadi letak
 * pemanggilnya (mis. di dalam footer) tidak memengaruhi lapisannya. Untuk jendela baru, utamakan `ui/dialog`;
 * ini untuk isi yang tidak cocok dengan jebakan fokusnya, seperti editor teks.
 */
export function ModalLayer({ label, onClose, className, children }: { label: string; onClose: () => void; /** Kelas kotak isinya */ className?: string; children: ReactNode }) {
	const box = useRef<HTMLDivElement>(null);
	const close = useRef(onClose);
	close.current = onClose;

	useEffect(() => {
		const back = document.activeElement as HTMLElement | null;
		holdPage();
		box.current?.focus({ preventScroll: true });
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || e.defaultPrevented) return;
			// Hanya jendela teratas yang menutup
			const layers = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
			if (layers[layers.length - 1] === box.current) close.current();
		};
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('keydown', onKey);
			releasePage();
			back?.focus?.({ preventScroll: true });
		};
	}, []);

	return createPortal(
		<div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
			<div aria-hidden className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
			<div
				ref={box}
				role="dialog"
				aria-modal="true"
				aria-label={label}
				tabIndex={-1}
				className={cn('relative max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-xl border border-border bg-background shadow-2xl outline-none', className)}>
				{children}
			</div>
		</div>,
		document.body,
	);
}
