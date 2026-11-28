import { lazy, Suspense, useEffect, useState, type ComponentProps } from 'react';

const Chat = lazy(() => import('@/components/public/ai-chat'));

/** AI chat dimuat saat browser senggang (atau segera setelah interaksi pertama), tidak menahan muat awal halaman. */
export default function AIChat(props: ComponentProps<typeof Chat>) {
	const [ready, setReady] = useState(() => (window as any).__aiChatReady === true);

	useEffect(() => {
		if (ready) return;
		const go = () => {
			(window as any).__aiChatReady = true;
			setReady(true);
		};
		const idle = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
		const timer = window.setTimeout(() => (idle ? idle(go, { timeout: 2000 }) : go()), 1800);
		window.addEventListener('pointerdown', go, { once: true, passive: true });
		return () => {
			window.clearTimeout(timer);
			window.removeEventListener('pointerdown', go);
		};
	}, [ready]);

	return ready ? (
		<Suspense fallback={null}>
			<Chat {...props} />
		</Suspense>
	) : null;
}
