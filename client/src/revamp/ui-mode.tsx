import { lazy, Suspense, useLayoutEffect } from 'react';
import { OfflineBar } from './offline-bar';
import { rememberUi } from './ui-hint';
import { useUiConfig } from './use-ui-config';

/** Berkas gaya tampilan baru dan Enco hanya diunduh bila dipakai. */
const Styles = lazy(() => import('./styles'));
const Mascot = lazy(() => import('./mascot'));

/** Menandai <html data-ui> sesuai sakelar di Settings; semua gaya baru bergantung pada tanda ini. */
export function UiMode() {
	const { config, isNew, isLoading } = useUiConfig();
	useLayoutEffect(() => {
		if (isLoading) return;
		if (isNew) document.documentElement.setAttribute('data-ui', 'new');
		else document.documentElement.removeAttribute('data-ui');
		rememberUi(isNew);
	}, [isNew, isLoading]);
	return isNew ? (
		<>
			<OfflineBar />
			<Suspense fallback={null}>
				<Styles />
				<Mascot config={config.mascot} />
			</Suspense>
		</>
	) : null;
}
