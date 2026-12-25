import { softNavigate } from '@/lib/page-transitions';
import AIChat from '@/components/public/ai-chat-lazy';
import Footer from '@/components/public/footer';
import {
	LibraryDetailItem,
	LibraryItemDetailContent,
} from '@/components/public/library-item-detail';
import Navbar from '@/components/public/navbar';
import { PageBreadcrumb } from '@/components/public/page-breadcrumb';
import RelatedContentSection from '@/components/public/related-content-section';
import {
	getMediaDisplayTypeForSlot,
	normalizeLibraryImageUrl,
} from '@/lib/library-display';
import { apiRequest } from '@/lib/queryClient';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useLocation, useParams } from 'wouter';
import { useTenant } from '@/lib/tenant-context';
import { useAlbumCovers } from '@/revamp/gallery';
import { useUiConfig } from '@/revamp/use-ui-config';
import { isObjectId, toSlug } from '@/utils/slug';

const NO_ALBUMS: any[] = [];

export default function LibraryDetailPage() {
	const { isNew } = useUiConfig();
	const { id } = useParams<{ id: string }>();
	const [, setLocation] = useLocation();
	const apiPath = isObjectId(id) ? `/api/library/${id}` : `/api/library/slug/${id}`;
	const { basePath } = useTenant();
	const bp = basePath || '';

	const scrollToSection = (sectionId: string) => {
		softNavigate(bp ? `${bp}/#${sectionId}` : `/#${sectionId}`);
	};

	const {
		data: item,
		isLoading,
		error,
	} = useQuery<LibraryDetailItem>({
		queryKey: ['library-item', id, apiPath],
		queryFn: async () => {
			const res = await apiRequest('GET', apiPath);
			return res.json();
		},
		enabled: !!id,
		retry: false,
	});

	type RelatedGallery = {
		_id: string;
		title: string;
		excerpt?: string;
		slug?: string;
		type?: 'photo' | 'video';
		tags?: string[];
		image?: string;
		mediaKind?: 'image' | 'video';
	};
	const { data: relatedGalleries = [] } = useQuery<RelatedGallery[]>({
		queryKey: ['library-related', item?._id],
		queryFn: async () => {
			const res = await apiRequest('GET', `/api/library/${item?._id}/related?limit=${isNew ? 4 : 2}`);
			return res.json();
		},
		enabled: !!item?._id,
		retry: false,
		staleTime: 5 * 60 * 1000,
	});

	// Album terkait dari folder Drive tidak membawa foto; sampulnya diambil dari daftar galeri.
	const { data: albums = NO_ALBUMS } = useQuery<any[]>({
		queryKey: ['/api/library', 'search'],
		queryFn: async () => {
			const body = await (await apiRequest('GET', '/api/library?page=1&limit=100')).json();
			return Array.isArray(body) ? body : (body?.data ?? []);
		},
		enabled: isNew && relatedGalleries.some((r) => !r.image || r.image.startsWith('data:')),
		staleTime: 60 * 1000,
	});
	const covers = useAlbumCovers(albums, isNew);

	useEffect(() => {
		if (item?.title) {
			document.title = `${item.title} | Galeri`;
		}
	}, [item?.title]);

	useEffect(() => {
		if (item?.title && id && isObjectId(id)) {
			const normalized = toSlug(item.title);
			if (normalized) setLocation(`/library/${normalized}`);
		}
	}, [id, item?.title, setLocation]);

	return (
		<div className="min-h-screen flex flex-col bg-background">
			<Navbar activeSection="" scrollToSection={scrollToSection} />
			<main className="flex-1">
				<div className={isNew ? 'ui-album mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 sm:pt-8 lg:px-8' : 'max-w-4xl mx-auto px-4 pt-8 pb-12'}>
					{error || (!isLoading && !item) ? (
						<PageBreadcrumb
							items={[
								{ label: 'Beranda', href: '/' },
								{ label: 'Galeri', href: '/library' },
								{ label: 'Tidak ditemukan' },
							]}
						/>
					) : item ? (
						<PageBreadcrumb
							items={[
								{ label: 'Beranda', href: '/' },
								{ label: 'Galeri', href: '/library' },
								{
									label:
										item.title.length > 52
											? `${item.title.slice(0, 52)}…`
											: item.title,
								},
							]}
						/>
					) : (
						<PageBreadcrumb
							items={[
								{ label: 'Beranda', href: '/' },
								{ label: 'Galeri', href: '/library' },
								{ label: '…' },
							]}
						/>
					)}

					{isLoading && (
						<div className="animate-pulse space-y-4">
							<div className="h-10 bg-muted rounded w-2/3" />
							<div className="aspect-video bg-muted rounded-lg" />
						</div>
					)}

					{error || (!isLoading && !item) ? (
						<div className="text-center py-16 text-muted-foreground">
							<p>Galeri tidak ditemukan atau tidak tersedia.</p>
						</div>
					) : null}

					{item ? (
						<article>
							<header className="mb-6">
								<h1 className={isNew ? 'break-words text-[28px] font-bold leading-[1.15] sm:text-[40px]' : 'text-3xl font-bold font-serif'}>{item.title}</h1>
								{item.authorsDisplay && (
									<p className="text-muted-foreground mt-2">
										By {item.authorsDisplay}
									</p>
								)}
							</header>
							<LibraryItemDetailContent item={item} showHeader={false} />
						</article>
					) : null}
					<RelatedContentSection
						heading="Galeri Terkait"
						items={relatedGalleries.map((r) => ({
							key: r._id,
							href: `/library/${r.slug || r._id}`,
							title: r.title,
							excerpt: r.excerpt,
							image: covers.get(r._id) ?? normalizeLibraryImageUrl(r.image),
							isVideo:
								getMediaDisplayTypeForSlot(
									{
										images: r.image ? [r.image] : [],
										mediaKinds: r.mediaKind ? [r.mediaKind] : undefined,
										type: r.type,
									},
									0,
								) === 'video',
							badges: r.tags,
						}))}
					/>
				</div>
			</main>
			<Footer />
			<AIChat pageContext={{ path: '/library', permissions: [] }} />
		</div>
	);
}
