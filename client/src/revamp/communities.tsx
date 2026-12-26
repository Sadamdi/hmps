import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { Button } from '@/components/ui/button';
import { softNavigate } from '@/lib/page-transitions';
import { Users } from 'lucide-react';
import { Link } from 'wouter';
import { EmptyState, PageHead } from './archive';

export type CommunityCard = { _id: string; name: string; slug: string; logoUrl?: string; description?: string };

export function CommunitiesPage({
	items,
	loading,
	failed,
	onRetry,
	canRegister,
}: {
	items: CommunityCard[];
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
	canRegister: boolean;
}) {
	return (
		<div className="flex min-h-screen flex-col">
			<Navbar activeSection="" scrollToSection={(id) => softNavigate(`/#${id}`)} />
			<main className="flex-1">
				<PageHead
					breadcrumb={[{ label: 'Beranda', href: '/' }, { label: 'Semua Komunitas' }]}
					title="Semua Komunitas"
					line="Tiap komunitas punya situs sendiri: berita, event, galeri, dan tokonya."
					scene="communities"
					action={
						canRegister ? (
							<Button asChild variant="outline" className="ui-press h-11 rounded-[10px] px-5">
								<Link href="/register">Daftarkan komunitas</Link>
							</Button>
						) : undefined
					}
				/>
				<div className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
					{loading ? (
						<div aria-busy="true" aria-label="Memuat komunitas" className="ui-communities">
							{[0, 1, 2].map((i) => (
								<div key={i} className="h-[104px] animate-pulse rounded-[14px] bg-muted" />
							))}
						</div>
					) : failed ? (
						<EmptyState
							title="Daftar komunitas belum bisa dimuat"
							text="Periksa koneksi, lalu coba lagi."
							action={
								<Button type="button" onClick={onRetry} className="ui-press h-11 rounded-[10px] px-5">
									Coba lagi
								</Button>
							}
						/>
					) : items.length === 0 ? (
						<EmptyState title="Belum ada komunitas" text="Komunitas muncul di sini setelah didaftarkan." />
					) : (
						<ul className="ui-communities">
							{items.map((c) => (
								<li key={c._id}>
									<Link href={`/${c.slug}`} className="ui-community">
										<span className="ui-community-logo">
											{c.logoUrl ? <img src={c.logoUrl} alt="" width={64} height={64} loading="lazy" /> : <Users aria-hidden className="h-7 w-7" />}
										</span>
										<span className="min-w-0">
											<span className="block text-[17px] font-bold leading-snug text-foreground">{c.name}</span>
											{c.description ? <span className="mt-1 line-clamp-2 text-[14px] leading-5 text-muted-foreground">{c.description}</span> : null}
										</span>
									</Link>
								</li>
							))}
						</ul>
					)}
				</div>
			</main>
			<Footer />
		</div>
	);
}
