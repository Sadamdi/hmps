import { queryClient } from '@/lib/queryClient';
import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

/** Pita kecil saat koneksi putus; data dimuat ulang sendiri begitu tersambung lagi. */
export function OfflineBar() {
	const [offline, setOffline] = useState(() => !navigator.onLine);
	useEffect(() => {
		const down = () => setOffline(true);
		const up = () => {
			setOffline(false);
			void queryClient.invalidateQueries();
		};
		window.addEventListener('offline', down);
		window.addEventListener('online', up);
		return () => {
			window.removeEventListener('offline', down);
			window.removeEventListener('online', up);
		};
	}, []);
	return (
		<div role="status" className={offline ? 'ui-offline' : undefined}>
			{offline ? (
				<>
					<WifiOff aria-hidden className="h-[18px] w-[18px] shrink-0" />
					Anda sedang luring. Yang tampil hanya halaman yang sudah dibuka.
				</>
			) : null}
		</div>
	);
}
