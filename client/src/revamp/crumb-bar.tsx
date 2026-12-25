import { PageBreadcrumb, type BreadcrumbItem } from '@/components/public/page-breadcrumb';
import { useUiConfig } from './use-ui-config';

/** Jejak halaman detail prodi: pita di tampilan lama, menyatu dengan halaman di tampilan baru. */
export function CrumbBar({ items }: { items: BreadcrumbItem[] }) {
	const { isNew } = useUiConfig();
	if (isNew) {
		return (
			<div className="mx-auto max-w-4xl px-4 pt-6 sm:pt-8">
				<PageBreadcrumb className="mb-0" items={items} />
			</div>
		);
	}
	return (
		<div className="bg-card border-b border-border">
			<div className="max-w-7xl mx-auto px-4 py-3">
				<PageBreadcrumb className="mb-0" items={items} />
			</div>
		</div>
	);
}
