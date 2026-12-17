/**
 * Pelengkap HTML untuk mesin pencari (produksi): isi + link internal di dalam #root,
 * canonical ke alamat sendiri, dan status 404 untuk halaman yang tidak ada.
 * React mengganti isi #root saat mount; bila JS gagal, isi ini tampil setelah 5 detik.
 */
import type { NextFunction, Request, Response } from 'express';
import { isReservedTenantSlug, SITE_ORIGIN } from '@shared/tenant-paths';

type Link = { href: string; label: string };
type PageSeo = {
	notFound?: boolean;
	title?: string;
	description?: string;
	h1?: string;
	text?: string;
	sections?: { heading: string; links: Link[] }[];
};

const esc = (s: unknown) =>
	String(s ?? '')
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');

/** HTML/Markdown tersimpan → teks polos dengan jeda paragraf. */
export function seoPlainText(raw: unknown, max = 20_000): string {
	return String(raw ?? '')
		.slice(0, max * 3)
		.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
		.replace(/<\/(p|div|h[1-6]|li|blockquote)\s*>|<br\s*\/?>/gi, '\n')
		.replace(/<[^<>]*>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/[ \t]+/g, ' ')
		.trim()
		.slice(0, max);
}

const toUrlSlug = (value: string) =>
	(value || '')
		.toLowerCase()
		.trim()
		.replace(/[^\w\s-]/g, '')
		.replace(/[\s_]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^-+|-+$/g, '')
		.substring(0, 80);

const MAIN_LINKS: Link[] = [
	{ href: '/', label: 'Beranda' },
	{ href: '/berita', label: 'Berita' },
	{ href: '/events', label: 'Event' },
	{ href: '/library', label: 'Galeri' },
	{ href: '/ruang-mahasiswa/karya', label: 'Karya Mahasiswa' },
	{ href: '/profil', label: 'Profil' },
	{ href: '/kelembagaan', label: 'Kelembagaan' },
	{ href: '/prodi', label: 'Prodi Teknik Informatika' },
	{ href: '/communities', label: 'Komunitas' },
];

type Index = {
	at: number;
	berita: Link[];
	events: (Link & { year: number; slug: string; id: string; description: string })[];
	years: number[];
	library: (Link & { slug: string; id: string; description: string })[];
	karya: Link[];
	students: Link[];
	products: (Link & { slug: string; description: string })[];
	storeBase: string;
	communities: Set<string>;
};

let cache: Index | null = null;
let loading: Promise<Index> | null = null;

async function loadIndex(): Promise<Index> {
	if (cache && Date.now() - cache.at < 120_000) return cache;
	if (loading) return loading;
	loading = (async () => {
		const db = await import('../../db/mongodb');
		const { karyaSitemapEntries } = await import('../routes/karya');
		const pub = { published: true };
		const [berita, yearDocs, events, libs, karya, products, store, comms] = await Promise.all([
			db.Berita.find(pub).select('slug title').sort({ createdAt: -1 }).lean(),
			db.EventYear.find({}).select('_id year').lean(),
			db.Event.find(pub).select('title yearId description').sort({ startDate: -1 }).lean(),
			db.Library.find(pub).select('title description fullDescription').sort({ createdAt: -1 }).lean(),
			karyaSitemapEntries(),
			db.StoreProduct.find(pub).select('slug name shortDescription descriptionHtml').lean(),
			db.StoreSettings.findOne({ key: 'default' }).select('navbarPath').lean(),
			db.Community.find({ status: 'active' }).select('slug').lean(),
		]);
		const yearMap = new Map((yearDocs as any[]).map((y) => [String(y._id), Number(y.year)]));
		const rawBase = String((store as any)?.navbarPath || '/toko').trim().replace(/\/+$/, '');
		const storeBase = rawBase.startsWith('/') && rawBase.length > 1 ? rawBase : '/toko';
		const slugLabel = (loc: string) => decodeURIComponent(loc.split('/').pop() || '').replace(/-/g, ' ');
		cache = {
			at: Date.now(),
			berita: (berita as any[]).filter((b) => b.slug).map((b) => ({ href: `/berita/${b.slug}`, label: String(b.title) })),
			years: Array.from(new Set(yearMap.values())).sort((a, b) => b - a),
			events: (events as any[]).flatMap((e) => {
				const year = yearMap.get(String(e.yearId));
				const slug = toUrlSlug(String(e.title || ''));
				return year && slug
					? [{ href: `/events/${year}/${slug}`, label: String(e.title), year, slug, id: String(e._id), description: String(e.description || '') }]
					: [];
			}),
			library: (libs as any[]).flatMap((l) => {
				const slug = toUrlSlug(String(l.title || ''));
				return slug
					? [{ href: `/library/${slug}`, label: String(l.title), slug, id: String(l._id), description: String(l.fullDescription || l.description || '') }]
					: [];
			}),
			karya: karya
				.filter((k) => /^\/ruang-mahasiswa\/karya\/[^/]+$/.test(k.loc))
				.map((k) => ({ href: k.loc, label: slugLabel(k.loc) })),
			students: karya
				.filter((k) => k.loc.startsWith('/ruang-mahasiswa/mahasiswa/'))
				.map((k) => ({ href: k.loc, label: slugLabel(k.loc) })),
			products: (products as any[]).filter((p) => p.slug).map((p) => ({
				href: `${storeBase}/${p.slug}`,
				label: String(p.name || p.slug),
				slug: String(p.slug),
				description: String(p.shortDescription || p.descriptionHtml || ''),
			})),
			storeBase,
			communities: new Set((comms as any[]).map((c) => String(c.slug).toLowerCase())),
		};
		return cache;
	})().finally(() => {
		loading = null;
	});
	return loading;
}

async function resolvePage(segs: string[]): Promise<PageSeo> {
	const idx = await loadIndex();
	const [a, b, c] = segs;
	const n = segs.length;
	const site = 'Himatif Encoder';

	if (n === 0) {
		return {
			h1: 'Himatif Encoder — Himpunan Mahasiswa Teknik Informatika UIN Malang',
			text: 'Website resmi Himatif Encoder: berita, event, galeri kegiatan, dan karya mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang.',
			sections: [
				{ heading: 'Berita terbaru', links: idx.berita.slice(0, 20) },
				{ heading: 'Event', links: idx.events.slice(0, 20) },
				{ heading: 'Karya mahasiswa', links: idx.karya.slice(0, 20) },
			],
		};
	}

	if (a === 'berita') {
		if (n === 1) return { h1: 'Berita Himatif Encoder', sections: [{ heading: 'Semua berita', links: idx.berita }] };
		if (n === 2) {
			const { Berita } = await import('../../db/mongodb');
			const item: any = await Berita.findOne({ slug: b, published: true }).select('title excerpt content author').lean();
			if (!item) return { notFound: true };
			return {
				h1: String(item.title),
				text: `${item.excerpt || ''}\n${seoPlainText(item.content)}\nPenulis: ${item.author || site}`,
				sections: [{ heading: 'Berita lainnya', links: idx.berita.filter((l) => l.href !== `/berita/${b}`).slice(0, 10) }],
			};
		}
		return {};
	}

	if (a === 'events') {
		if (n === 1) {
			return {
				h1: 'Event Himatif Encoder',
				sections: [
					{ heading: 'Per tahun', links: idx.years.map((y) => ({ href: `/events/${y}`, label: `Event ${y}` })) },
					{ heading: 'Event terbaru', links: idx.events.slice(0, 40) },
				],
			};
		}
		if (n === 2 && b === 'all') {
			return {
				title: `Semua Event | ${site}`,
				description: 'Daftar lengkap event dan kegiatan Himatif Encoder, Teknik Informatika UIN Malang.',
				h1: 'Semua event Himatif Encoder',
				sections: [{ heading: 'Semua event', links: idx.events }],
			};
		}
		if (n === 2) {
			const year = Number(b);
			if (!idx.years.includes(year)) return { notFound: true };
			return {
				title: `Event ${year} | ${site}`,
				description: `Event dan kegiatan Himatif Encoder, Teknik Informatika UIN Malang, tahun ${year}.`,
				h1: `Event Himatif Encoder ${year}`,
				sections: [{ heading: `Event ${year}`, links: idx.events.filter((e) => e.year === year) }],
			};
		}
		if (n === 3) {
			const ev = idx.events.find((e) => e.slug === c || e.id === c);
			if (!ev) return { notFound: true };
			return { h1: ev.label, text: seoPlainText(ev.description), sections: [{ heading: `Event ${ev.year} lainnya`, links: idx.events.filter((e) => e.year === ev.year && e.id !== ev.id).slice(0, 15) }] };
		}
		return { notFound: true };
	}

	if (a === 'library') {
		if (n === 1) return { h1: 'Galeri kegiatan Himatif Encoder', sections: [{ heading: 'Galeri', links: idx.library }] };
		if (n === 2) {
			const it = idx.library.find((l) => l.slug === b || l.id === b);
			if (!it) return { notFound: true };
			return { h1: it.label, text: seoPlainText(it.description), sections: [{ heading: 'Galeri lainnya', links: idx.library.filter((l) => l.id !== it.id).slice(0, 15) }] };
		}
		return { notFound: true };
	}

	if (a === 'ruang-mahasiswa') {
		if (b === 'karya' && n === 2) {
			return {
				title: `Karya Mahasiswa Teknik Informatika UIN Malang | ${site}`,
				description: 'Kumpulan karya, proyek, dan portofolio mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang.',
				h1: 'Karya mahasiswa Teknik Informatika UIN Malang',
				sections: [
					{ heading: 'Karya', links: idx.karya },
					{ heading: 'Profil mahasiswa', links: idx.students },
				],
			};
		}
		if (b === 'karya' && n === 3 && c !== 'tag') {
			const { karyaSeoProject } = await import('../routes/karya');
			const data = await karyaSeoProject(c);
			if (!data) return { notFound: true };
			const p: any = data.project;
			const s: any = data.student;
			return {
				h1: String(p.title),
				text: `${p.summary || ''}\n${seoPlainText(p.description)}\n${(p.tags || []).join(', ')}`,
				sections: [
					{ heading: 'Pembuat', links: [{ href: `/ruang-mahasiswa/mahasiswa/${s.username}`, label: String(s.name || s.username) }] },
					{ heading: 'Karya lainnya', links: idx.karya.filter((l) => l.href !== `/ruang-mahasiswa/karya/${p.slug}`).slice(0, 12) },
				],
			};
		}
		if (b === 'karya' && n === 4 && c === 'tag') {
			const { karyaSeoTag } = await import('../routes/karya');
			const data = await karyaSeoTag(segs[3]);
			if (!data) return { notFound: true };
			return { h1: `Karya mahasiswa bertag #${data.tag}`, sections: [{ heading: 'Karya', links: idx.karya }] };
		}
		if (b === 'mahasiswa' && n === 3) {
			const { karyaSeoStudent } = await import('../routes/karya');
			const data = await karyaSeoStudent(c);
			if (!data) return { notFound: true };
			const s: any = data.student;
			return {
				h1: String(s.name || s.username),
				text: [s.headline, seoPlainText(s.bio, 3000), (s.skills || []).join(', ')].filter(Boolean).join('\n'),
				sections: [{ heading: 'Karya mahasiswa lainnya', links: idx.karya.slice(0, 20) }],
			};
		}
		return {};
	}

	if (a === 'toko' || `/${a}`.toLowerCase() === idx.storeBase.toLowerCase()) {
		if (n === 1) return { h1: 'Merchandise Himatif Encoder', sections: [{ heading: 'Produk', links: idx.products }] };
		if (n === 2) {
			if (['cart', 'orders', 'masuk', 'daftar', 'akun'].includes(b)) return {};
			const p = idx.products.find((x) => x.slug === b);
			if (!p) return { notFound: true };
			return { h1: p.label, text: seoPlainText(p.description, 3000), sections: [{ heading: 'Produk lainnya', links: idx.products.filter((x) => x.slug !== b) }] };
		}
		return {};
	}

	if (isReservedTenantSlug(a)) return {};
	return idx.communities.has(a.toLowerCase()) ? {} : { notFound: true };
}

const DEFAULT_CANONICAL = /<link\s+rel="canonical"\s+href="https:\/\/himatif-encoder\.com\/?"\s*\/?>/;

export function applyPageSeo(html: string, pathname: string, page: PageSeo): string {
	let out = html;
	if (page.notFound) {
		return out
			.replace(/<link\s[^>]*rel="canonical"[^>]*>/, '')
			.replace(/<meta\s[^>]*name="robots"[^>]*>/g, '')
			.replace('</head>', () => '<meta name="robots" content="noindex" />\n</head>');
	}
	if (pathname !== '/') {
		const self = `${SITE_ORIGIN}${pathname.replace(/\/+$/, '')}`;
		if (DEFAULT_CANONICAL.test(out)) {
			out = out
				.replace(DEFAULT_CANONICAL, () => `<link rel="canonical" href="${esc(self)}" />`)
				.replace(/<meta\s[^>]*property="og:url"[^>]*>/, () => `<meta property="og:url" content="${esc(self)}" />`);
		}
	}
	if (page.title) {
		out = out
			.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(page.title)}</title>`)
			.replace(/<meta\s[^>]*property="og:title"[^>]*>/, () => `<meta property="og:title" content="${esc(page.title)}" />`);
	}
	if (page.description) {
		out = out
			.replace(/<meta\s[^>]*name="description"[^>]*>/, () => `<meta name="description" content="${esc(page.description)}" />`)
			.replace(/<meta\s[^>]*property="og:description"[^>]*>/, () => `<meta property="og:description" content="${esc(page.description)}" />`);
	}
	if (page.h1) {
		const list = (links: Link[]) =>
			`<ul>${links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join('')}</ul>`;
		const paras = (page.text || '')
			.split(/\n+/)
			.map((t) => t.trim())
			.filter(Boolean)
			.map((t) => `<p>${esc(t)}</p>`)
			.join('');
		const sections = (page.sections || [])
			.filter((s) => s.links.length)
			.map((s) => `<h2>${esc(s.heading)}</h2>${list(s.links)}`)
			.join('');
		const block =
			'<div id="root"><div style="opacity:0;animation:ssr-seo 0s 5s forwards;max-width:46rem;margin:0 auto;padding:2rem 1rem">' +
			'<style>@keyframes ssr-seo{to{opacity:1}}</style>' +
			`<h1>${esc(page.h1)}</h1>${paras}${sections}<nav>${list(MAIN_LINKS)}</nav></div></div>`;
		out = out.replace('<div id="root"></div>', () => block);
	}
	return out;
}

export function seoHtmlMiddleware(req: Request, res: Response, next: NextFunction) {
	if (req.method !== 'GET' && req.method !== 'HEAD') return next();
	const p = req.path;
	if (/^\/(api|assets|uploads|attached_assets|thumb|go|dashboard)(\/|$)/.test(p)) return next();
	let segs: string[];
	try {
		segs = p.split('/').filter(Boolean).map((x) => decodeURIComponent(x));
	} catch {
		return next();
	}
	// Nama berkas (favicon.ico dsb.) bukan halaman; tag karya boleh bertitik (node.js).
	if (segs.length && /\.\w{2,5}$/.test(segs[segs.length - 1]) && segs[2] !== 'tag') return next();

	const send = res.send.bind(res);
	res.send = ((body?: any) => {
		if (typeof body !== 'string' || res.statusCode !== 200 || !body.includes('<div id="root"></div>')) {
			return send(body);
		}
		res.send = send as typeof res.send;
		resolvePage(segs)
			// Database bermasalah: kirim apa adanya, jangan pernah 404 karena gangguan.
			.catch((): PageSeo => ({}))
			.then((page) => {
				if (page.notFound) res.status(404);
				send(applyPageSeo(body, p, page));
			})
			.catch(next);
		return res;
	}) as typeof res.send;
	next();
}
