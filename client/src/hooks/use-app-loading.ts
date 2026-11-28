import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { queryClient } from '@/lib/queryClient';

const LOAD_SESSION_KEY = 'app-loaded';
const CRITICAL_ASSETS = [
	DEFAULT_IMAGE_URL,
	'/attached_assets/content/1753431673566_LOGO_HMPS___Himatif__b27bdf89e7255aaa.webp',
];

function wasLoadedThisSession() {
	if (typeof window === 'undefined') return false;
	try {
		return sessionStorage.getItem(LOAD_SESSION_KEY) === 'true';
	} catch {
		return false;
	}
}

export function useAppLoading() {
	const [isLoading, setIsLoading] = useState(() => !wasLoadedThisSession());
	const [assetsLoaded, setAssetsLoaded] = useState(() => wasLoadedThisSession());
	const [contentLoaded, setContentLoaded] = useState(() => wasLoadedThisSession());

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

				// Gambar hero dimuat oleh Hero sendiri (URL berversi). Di sini cukup datanya, agar tidak diunduh dua kali
				// dan layar pembuka tidak menunggu belasan gambar divisi.
				void queryClient.prefetchQuery({ queryKey: ['/api/home-images/active'], staleTime: 30 * 1000 });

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
				setIsLoading(false);
			}, 100);

			return () => clearTimeout(completeTimer);
		}
	}, [assetsLoaded, contentLoaded]);

	const completeLoading = useCallback(() => {
		setIsLoading(false);
		try {
			sessionStorage.setItem(LOAD_SESSION_KEY, 'true');
		} catch {
			/* storage can be unavailable */
		}
	}, []);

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
