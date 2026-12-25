import { Search } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';

const SearchDialog = lazy(() => import('./search-dialog'));

/** Tombol cari di header. `shortcut` hanya dipasang di satu tombol supaya Ctrl+K tidak terbuka dua kali. */
export function SearchButton({ shortcut = false }: { shortcut?: boolean }) {
	const [open, setOpen] = useState(false);
	const [used, setUsed] = useState(false);
	useEffect(() => {
		if (!shortcut) return;
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				setUsed(true);
				setOpen(true);
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [shortcut]);
	return (
		<>
			<button
				type="button"
				aria-label="Cari"
				aria-haspopup="dialog"
				onClick={() => {
					setUsed(true);
					setOpen(true);
				}}
				className="grid place-items-center rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
				<Search className="h-[18px] w-[18px]" />
			</button>
			{used ? (
				<Suspense fallback={null}>
					<SearchDialog open={open} onOpenChange={setOpen} />
				</Suspense>
			) : null}
		</>
	);
}
