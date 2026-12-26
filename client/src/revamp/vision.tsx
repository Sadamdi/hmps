import { HIMATIF_MISSION, HIMATIF_VISION } from '@shared/himatif-defaults';
import { parseVisionMission } from '@shared/vision-mission';
import { useQuery } from '@tanstack/react-query';

/** Visi sebagai satu kalimat besar, misi sebagai daftar bernomor yang bisa dibaca cepat. */
export function VisionPanel() {
	const { data: settings, isLoading } = useQuery<{ visionMission?: string }>({ queryKey: ['/api/settings'] });
	const saved = settings?.visionMission?.trim();
	const { visi, misi } = saved ? parseVisionMission(saved) : { visi: HIMATIF_VISION, misi: HIMATIF_MISSION };
	if (isLoading) return <div className="mx-auto min-h-[420px] max-w-7xl" aria-busy="true" />;
	return (
		<section id="vision-mission" className="scroll-mt-20" aria-label="Visi dan misi">
			<div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
				<div className="ui-vision">
					<h2 className="text-lg font-bold text-primary">Visi</h2>
					<p className="ui-vision-text">{visi}</p>
				</div>
				{misi.length > 0 ? (
					<div className="mt-10 sm:mt-14">
						<h2 className="text-2xl font-bold text-foreground sm:text-3xl">Misi</h2>
						<ol className="ui-mission">
							{misi.map((item, i) => (
								<li key={i}>
									<span aria-hidden className="ui-mission-no">{i + 1}</span>
									<p>{item}</p>
								</li>
							))}
						</ol>
					</div>
				) : null}
			</div>
		</section>
	);
}
