import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Calendar, ChevronDown, Code2, FileText, GraduationCap, Home, Images, Menu, ShoppingBag, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';

interface MenuLink {
	id?: string;
	label: string;
	href?: string;
	month?: number;
	children?: MenuLink[];
}
interface MenuItem extends Omit<MenuLink, 'id'> {
	id: string;
	icon: ReactNode;
	externalHref?: string;
}

/** Menu di bilah, urut dari yang paling sering dicari. Empat pertama yang ditampilkan situs ini yang dipakai. */
const PRIMARY: [string, LucideIcon][] = [['home', Home], ['berita', FileText], ['karya', Code2], ['toko', ShoppingBag], ['events', Calendar], ['library', Images], ['prodi', GraduationCap]];

const isPage = (href?: string) => !!href && href.startsWith('/') && !href.includes('#');
/** Nama pendek supaya muat satu baris di bilah. */
const shortLabel = (id: string, label: string) => (id === 'karya' ? 'Karya' : label.length > 11 ? label.split(' ').pop()! : label);
const pathOf = (href: string) => href.split(/[?#]/)[0].replace(/\/$/, '') || '/';

/** Halaman tujuan sebuah menu, juga bila menunya digabung di dalam kelompok. */
function findPage(items: MenuItem[], id: string): { label: string; href: string } | null {
	const item: MenuLink | undefined = items.find((i) => i.id === id) ?? items.flatMap((i) => i.children ?? []).find((c) => c.id === id);
	const href = item?.children?.find((c) => isPage(c.href))?.href ?? (isPage(item?.href) ? item?.href : undefined);
	return item && href ? { label: item.label, href } : null;
}

/** Menu HP gaya bilah bawah: menu utama selalu terlihat, sisanya di laci samping, sama seperti dashboard. */
export default function MobileBar({ items, homeHref, brand, account, onSelect }: { items: MenuItem[]; homeHref: string; brand: ReactNode; account: ReactNode; onSelect: (link: MenuLink) => void }) {
	const [open, setOpen] = useState(false);
	const [location] = useLocation();
	useEffect(() => setOpen(false), [location]);
	const here = pathOf(location);
	const active = (href: string) => (pathOf(href) === pathOf(homeHref) ? here === pathOf(homeHref) : here === pathOf(href) || here.startsWith(`${pathOf(href)}/`));
	const bar = useMemo(
		() =>
			PRIMARY.map(([id, Icon]) => {
				const page = id === 'home' ? { label: 'Beranda', href: homeHref } : findPage(items, id);
				return page ? { ...page, id, Icon } : null;
			})
				.filter((x): x is NonNullable<typeof x> => !!x)
				.slice(0, 4),
		[items, homeHref],
	);
	const covered = bar.some((b) => active(b.href));
	// Laci ditutup dulu: halaman baru bisa digulir ke bagiannya setelah kuncinya lepas
	const pick = (link: MenuLink) => {
		setOpen(false);
		window.setTimeout(() => onSelect(link), 60);
	};
	const link = (c: MenuLink) => (
		<button key={c.href ?? `${c.month}-${c.label}`} type="button" aria-current={isPage(c.href) && active(c.href!) && !c.href!.includes('?') ? 'page' : undefined} onClick={() => pick(c)}>
			{c.label}
		</button>
	);
	return (
		<>
			<nav aria-label="Menu cepat" className="ui-dash-bar ui-pub-bar events-mobile-nav" data-enco-floor>
				{bar.map(({ id, href, label, Icon }) => (
					<Link key={id} href={href} aria-current={active(href) ? 'page' : undefined} onClick={() => here === pathOf(href) && window.scrollTo({ top: 0, behavior: 'smooth' })}>
						<Icon aria-hidden className="h-5 w-5" />
						<span className="max-w-full truncate px-1">{shortLabel(id, label)}</span>
					</Link>
				))}
				<button type="button" aria-haspopup="dialog" data-current={!covered || undefined} onClick={() => setOpen(true)}>
					<Menu aria-hidden className="h-5 w-5" />
					<span>Menu</span>
				</button>
			</nav>
			<Sheet open={open} onOpenChange={setOpen}>
				<SheetContent side="right" className="ui-dash-sheet ui-pub-sheet">
					<SheetTitle className="sr-only">Menu situs</SheetTitle>
					<SheetDescription className="sr-only">Semua halaman dan akun Anda.</SheetDescription>
					<div className="ui-pub-brand">{brand}</div>
					<nav aria-label="Semua menu">
						{items.map((item) =>
							item.children?.length ? (
								<details key={item.id} name="menu-situs" open={item.children.some((c) => [c, ...(c.children ?? [])].some((x) => isPage(x.href) && active(x.href!))) || undefined}>
									<summary>
										{item.icon}
										<span>{item.label}</span>
										<ChevronDown aria-hidden className="ui-pub-arrow h-4 w-4" />
									</summary>
									{item.children.map((c) =>
										c.children?.length ? (
											<div key={c.id ?? c.label} role="group" aria-label={c.label}>
												<p aria-hidden>{c.label}</p>
												{c.children.map(link)}
											</div>
										) : (
											link(c)
										),
									)}
								</details>
							) : (
								<button key={item.id} type="button" className="ui-pub-top" onClick={() => pick({ ...item, href: item.externalHref ?? (item.id === 'home' ? homeHref : item.href) })}>
									{item.icon}
									<span>{item.label}</span>
								</button>
							),
						)}
					</nav>
					<div className="ui-pub-account">{account}</div>
				</SheetContent>
			</Sheet>
		</>
	);
}
