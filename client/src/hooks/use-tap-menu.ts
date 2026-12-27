import { useRef, type PointerEvent } from 'react';

/**
 * Pemicu DropdownMenu yang terbuka saat jari diangkat, bukan saat ditekan. Bawaannya terbuka saat ditekan; di layar
 * sentuh panelnya bisa muncul tepat di bawah jari, lalu ketukan yang sama menekan salah satu isinya (misalnya "Keluar").
 */
export function useTapMenu(open: boolean, onOpenChange: (open: boolean) => void) {
	const wasOpen = useRef(false);
	return {
		onPointerDown: (e: PointerEvent) => {
			wasOpen.current = open;
			e.preventDefault();
		},
		onClick: () => onOpenChange(!wasOpen.current),
	};
}
