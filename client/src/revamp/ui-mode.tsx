import { lazy, Suspense, useLayoutEffect } from 'react';
import { useUiConfig } from './use-ui-config';

/** Berkas gaya tampilan baru hanya diunduh bila dipakai. */
const Styles = lazy(() => import('./styles'));

/** Menandai <html data-ui> sesuai sakelar di Settings; semua gaya baru bergantung pada tanda ini. */
export function UiMode() {
	const { isNew } = useUiConfig();
	useLayoutEffect(() => {
		if (isNew) document.documentElement.setAttribute('data-ui', 'new');
		else document.documentElement.removeAttribute('data-ui');
	}, [isNew]);
	return isNew ? (
		<Suspense fallback={null}>
			<Styles />
		</Suspense>
	) : null;
}
