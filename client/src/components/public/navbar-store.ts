/**
 * Navbar situs utama hanya dipasang sekali (NavbarHost). Halaman cukup "mendaftarkan" propnya,
 * sehingga pindah halaman tidak membongkar dan membuat ulang navbar.
 */
export interface NavbarProps {
	activeSection: string;
	scrollToSection: (id: string) => void;
}

const slots = new Map<symbol, NavbarProps>();
const listeners = new Set<() => void>();
let current: NavbarProps | null = null;

function emit() {
	let last: NavbarProps | null = null;
	slots.forEach((props) => {
		last = props;
	});
	current = last;
	listeners.forEach((listener) => listener());
}

export function setNavbarSlot(id: symbol, props: NavbarProps) {
	const old = slots.get(id);
	if (old && old.activeSection === props.activeSection && old.scrollToSection === props.scrollToSection) return;
	slots.set(id, props);
	emit();
}

export function removeNavbarSlot(id: symbol) {
	if (slots.delete(id)) emit();
}

export function subscribeNavbar(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export const getNavbarProps = () => current;
