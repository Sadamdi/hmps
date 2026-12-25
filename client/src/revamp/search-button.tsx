import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { lazy, Suspense, useEffect, useState } from 'react';

const SearchDialog = lazy(() => import('./search-dialog'));

/** Tombol cari di header. `shortcut` hanya dipasang di satu tombol supaya Ctrl+K tidak terbuka dua kali. */
export function SearchButton({ shortcut = false, labelled = false }: { shortcut?: boolean; labelled?: boolean }) {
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
	const show = () => {
		setUsed(true);
		setOpen(true);
	};
	return (
		<>
			{labelled ? (
				<Button type="button" variant="outline" aria-haspopup="dialog" onClick={show} className="ui-press h-11 gap-2 rounded-[10px] px-5">
					<Search aria-hidden className="h-[18px] w-[18px]" />
					Cari halaman
				</Button>
			) : (
				<button
					type="button"
					aria-label="Cari"
					aria-haspopup="dialog"
					onClick={show}
					className="grid place-items-center rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
					<Search className="h-[18px] w-[18px]" />
				</button>
			)}
			{used ? (
				<Suspense fallback={null}>
					<SearchDialog open={open} onOpenChange={setOpen} />
				</Suspense>
			) : null}
		</>
	);
}
