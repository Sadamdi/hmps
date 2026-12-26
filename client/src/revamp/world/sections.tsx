import { PublicSectionHeader } from '@/components/public/section-header';
import { usePublicBrand } from '@/hooks/use-public-brand';
import { useTenant } from '@/lib/tenant-context';
import { HIMATIF_MISSION, HIMATIF_VISION } from '@shared/himatif-defaults';
import type { AboutPageLambangItem, AboutPageTrackRecordItem } from '@shared/schema';
import type { UiConfig } from '@shared/ui-config';
import { parseVisionMission } from '@shared/vision-mission';
import { useQuery } from '@tanstack/react-query';
import { Award, Milestone, Target } from 'lucide-react';
import { useUiConfig } from '../use-ui-config';
import Emblem from './emblem';
import History from './history';
import VisionArt from './vision';

/** Bagian bergambar lengkap dengan judulnya. `preview` = nilai yang belum disimpan, dipakai pratinjau dashboard. */
export function HistorySection({ records, preview }: { records: AboutPageTrackRecordItem[]; preview?: UiConfig['history'] }) {
	const { config } = useUiConfig();
	return (
		<section id="sejarah" className="scroll-mt-20 py-14 sm:py-20">
			<div className="px-4"><PublicSectionHeader eyebrow="Sejarah" icon={<Milestone />} title="Rekam Jejak Ketua Himpunan & Divisi" className="!mb-6" /></div>
			<History records={records} config={preview ?? config.history} />
		</section>
	);
}

export function EmblemSection({ items, preview }: { items: AboutPageLambangItem[]; preview?: UiConfig['emblem'] }) {
	const { config } = useUiConfig();
	const { siteName } = usePublicBrand();
	const { isTenant } = useTenant();
	return (
		<section id="filosofi" className="scroll-mt-20 py-14 sm:py-20">
			<div className="mx-auto max-w-6xl px-4 sm:px-6">
				<PublicSectionHeader eyebrow="Filosofi" icon={<Award />} title={`Filosofi Lambang ${siteName}`} className="!mb-8" />
				<Emblem items={items} config={preview ?? config.emblem} community={isTenant} />
			</div>
		</section>
	);
}

export function VisionSection({ preview }: { preview?: UiConfig['vision'] }) {
	const { config } = useUiConfig();
	const { data: settings, isLoading } = useQuery<{ visionMission?: string }>({ queryKey: ['/api/settings'] });
	const saved = settings?.visionMission?.trim();
	const { visi, misi } = saved ? parseVisionMission(saved) : { visi: HIMATIF_VISION, misi: HIMATIF_MISSION };
	return (
		<section id="vision-mission" className="scroll-mt-20 py-14 sm:py-20">
			<div className="mx-auto max-w-6xl px-4 sm:px-6">
				<PublicSectionHeader eyebrow="Kelembagaan" icon={<Target />} title="Visi & Misi" className="!mb-8" />
				{isLoading ? <div aria-busy="true" className="min-h-[620px] animate-pulse rounded-3xl bg-muted" /> : <VisionArt visi={visi} misi={misi} config={preview ?? config.vision} />}
			</div>
		</section>
	);
}
