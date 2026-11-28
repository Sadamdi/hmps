import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { thumb } from '@/lib/thumb';
import { useCallback, useEffect, useState } from 'react';
import { queryClient } from '@/lib/queryClient';

const LOAD_SESSION_KEY = 'app-loaded';
// Hanya yang benar-benar tampil di layar pembuka (alamat sama dengan LoadingScreen)
const CRITICAL_ASSETS = [DEFAULT_IMAGE_URL, '/thumb/320/attached_assets/content/1753431673566_LOGO_HMPS___Himatif__b27bdf89e7255aaa.webp'];

function wasLoadedThisSession() {
	if (typeof window === 'undefined') return false;
	try {
		return sessionStorage.getItem(LOAD_SESSION_KEY) === 'true';
	} catch {
		return false;
	}
}

type ActiveHomeImages = {
	desktopMode?: 'bennerfull' | 'combined';
	updatedAt?: string;
	banners?: Record<string, string>;
	people?: Record<string, string>;
};

export function useAppLoading() {
	const [isLoading, setIsLoading] = useState(() => !wasLoadedThisSession());
	const [assetsLoaded, setAssetsLoaded] = useState(() => wasLoadedThisSession());
	const [contentLoaded, setContentLoaded] = useState(() => wasLoadedThisSession());

	const completeLoading = useCallback(() => {
		setIsLoading(false);
		try {
			sessionStorage.setItem(LOAD_SESSION_KEY, 'true');
		} catch {
			/* storage can be unavailable */
		}
	}, []);

	// Preload asset penting dari local assets
	useEffect(() => {
		const preloadCriticalAssets = async () => {
			try {
				const imagePromises: Promise<unknown>[] = [];
				const decodeImage = (src: string) =>
					new Promise<void>((resolve) => {
						const img = new Image();
						img.onload = async () => {
							try {
								await img.decode();
							} catch {
								// ignore decode errors; onload already indicates it's usable
							}
							resolve();
						};
						img.onerror = () => resolve();
						img.src = src;
					});

				CRITICAL_ASSETS.forEach((src) => imagePromises.push(decodeImage(src)));

				// Mulai unduh gambar hero sedini mungkin dengan URL yang SAMA persis dengan Hero (berversi) agar tidak dobel.
				// Tidak ditunggu: layar pembuka tidak tertahan belasan gambar.
				void queryClient
					.fetchQuery<ActiveHomeImages>({ queryKey: ['/api/home-images/active'], staleTime: 30 * 1000 })
					.then((active) => {
						if (active?.desktopMode !== 'combined' || window.innerWidth < 768) return;
						const ts = active.updatedAt ? new Date(active.updatedAt).getTime() : 0;
						const suffix = ts ? `?v=${ts}` : '';
						const urls = new Set([...Object.values(active.banners || {}), ...Object.values(active.people || {})]);
						urls.forEach((url) => {
							if (typeof url !== 'string' || !url) return;
							const img = new Image();
							img.decoding = 'async';
							img.src = thumb(url, 960) + suffix;
						});
					})
					.catch(() => {});

				await Promise.all(imagePromises);

				// Langsung set assets loaded tanpa delay tambahan
				setAssetsLoaded(true);
			} catch (error) {
				console.log('Error preloading assets:', error);
				setAssetsLoaded(true);
			}
		};

		preloadCriticalAssets();
		const failSafe = window.setTimeout(() => {
			setAssetsLoaded(true);
			setContentLoaded(true);
		}, 3000);
		return () => window.clearTimeout(failSafe);
	}, []);

	// Simulasi loading content (lebih cepat)
	useEffect(() => {
		const contentTimer = setTimeout(() => {
			setContentLoaded(true);
		}, 300); // Lebih cepat dari 600ms

		return () => clearTimeout(contentTimer);
	}, []);

	// Complete loading when both assets and content are loaded
	useEffect(() => {
		if (assetsLoaded && contentLoaded) {
			const completeTimer = setTimeout(() => {
				// Sekaligus dicatat, agar refresh pada sesi yang sama tidak memunculkan layar pembuka lagi
				completeLoading();
			}, 100);

			return () => clearTimeout(completeTimer);
		}
	}, [assetsLoaded, contentLoaded, completeLoading]);

	const forceComplete = useCallback(() => {
		setAssetsLoaded(true);
		setContentLoaded(true);
		completeLoading();
	}, [completeLoading]);

	return {
		isLoading,
		assetsLoaded,
		contentLoaded,
		completeLoading,
		forceComplete,
	};
}
