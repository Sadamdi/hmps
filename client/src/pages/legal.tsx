import Footer from '@/components/public/footer';
import Navbar from '@/components/public/navbar';
import { softNavigate } from '@/lib/page-transitions';
import { PageHead } from '@/revamp/archive';
import { LEGAL_PAGES, PRIVACY_PAGE, type LegalSection } from '@shared/legal-pages';
import { useEffect } from 'react';
import { Link, useLocation } from 'wouter';

const longDate = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });
const LINK = 'inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4';

function SectionLink({ href, label }: LegalSection['links'][number]) {
	if (href.startsWith('/')) return <Link href={href} className={LINK}>{label}</Link>;
	const outside = href.startsWith('http');
	return (
		<a href={href} className={LINK} {...(outside ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
			{label}
		</a>
	);
}

/** Kebijakan privasi dan ketentuan layanan: satu kerangka, isinya di shared/legal-pages.ts. */
export default function LegalPage() {
	const [location] = useLocation();
	const page = LEGAL_PAGES.find((p) => location.startsWith(p.path)) || PRIVACY_PAGE;
	const other = LEGAL_PAGES.find((p) => p !== page)!;

	useEffect(() => {
		document.title = page.seoTitle;
		document.querySelector('link[rel="canonical"]')?.setAttribute('href', `https://himatif-encoder.com${page.path}`);
		document.querySelector('meta[name="description"]')?.setAttribute('content', page.description);
	}, [page]);

	return (
		<div className="flex min-h-screen flex-col bg-background">
			<Navbar activeSection="" scrollToSection={(id) => softNavigate(`/#${id}`)} />
			<main className="flex-1">
				<PageHead
					breadcrumb={[{ label: 'Beranda', href: '/' }, { label: page.title }]}
					title={page.title}
					line={page.line}
					campus="rektorat"
				/>
				<div className="mx-auto grid max-w-7xl gap-x-12 gap-y-8 px-4 pb-16 pt-8 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:px-8">
					<nav aria-label="Isi halaman" className="lg:sticky lg:top-24 lg:self-start">
						<p className="mb-2 text-sm font-semibold text-foreground">Isi halaman</p>
						<ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-1">
							{page.sections.map((s) => (
								<li key={s.id}>
									<a href={`#${s.id}`} className="flex min-h-11 items-center text-[15px] leading-5 text-muted-foreground hover:text-primary lg:min-h-9">
										{s.heading}
									</a>
								</li>
							))}
						</ul>
					</nav>
					<article className="min-w-0 max-w-[68ch] text-base leading-7 text-foreground">
						<p className="text-sm text-muted-foreground">
							Berlaku sejak <time dateTime={page.updated}>{longDate(page.updated)}</time>
						</p>
						{page.sections.map((s) => (
							<section key={s.id} id={s.id} aria-labelledby={`${s.id}-judul`} className="scroll-mt-24 pt-8">
								<h2 id={`${s.id}-judul`} className="text-xl font-bold leading-snug sm:text-2xl">{s.heading}</h2>
								{s.paras.map((p) => <p key={p} className="mt-3">{p}</p>)}
								{s.items ? (
									<ul className="mt-3 list-disc space-y-2 pl-5 marker:text-primary">
										{s.items.map((it) => <li key={it}>{it}</li>)}
									</ul>
								) : null}
								{s.links.length ? <p className="mt-2 flex flex-wrap gap-x-6">{s.links.map((l) => <SectionLink key={l.href} {...l} />)}</p> : null}
							</section>
						))}
						<p className="mt-10 border-t border-border pt-4">
							<Link href={other.path} className={LINK}>{other.title}</Link>
						</p>
					</article>
				</div>
			</main>
			<Footer />
		</div>
	);
}
