import { apiRequest } from '@/lib/queryClient';
import { useTenant } from '@/lib/tenant-context';
import type { UiConfig } from '@shared/ui-config';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { buildGroups, sortPeriods, type OrgDivision, type OrgMember } from './organization';

type GroupConfig = Pick<UiConfig['structure'], 'groupOrder' | 'hiddenGroups' | 'defaultPeriod'>;

interface Overview {
	periods: string[];
	period: string;
	members: OrgMember[];
	divisions: OrgDivision[];
	positions: { name: string; order: number }[];
}
const EMPTY: Overview = { periods: [], period: '', members: [], divisions: [], positions: [] };

/** Pengurus satu periode yang sudah tersusun per divisi; dipakai semua bentuk halaman Kelembagaan. */
export function useOrganization(config: GroupConfig, pickedPeriod = '') {
	const { slug, isTenant } = useTenant();
	const scope = isTenant && slug ? slug : 'main';
	const wanted = pickedPeriod || config.defaultPeriod;
	const query = useQuery<Overview>({
		// Berawalan kunci anggota supaya ikut diperbarui setelah pengurus diubah di dashboard
		queryKey: [scope, '/api/organization/members', 'overview', wanted],
		queryFn: async () => (await (await apiRequest('GET', `/api/organization/overview${wanted ? `?period=${encodeURIComponent(wanted)}` : ''}`)).json()).data,
		placeholderData: (previous) => previous,
	});
	const data = query.data ?? EMPTY;
	const periods = useMemo(() => sortPeriods(data.periods), [data.periods]);

	const { groupOrder, hiddenGroups } = config;
	const groups = useMemo(() => buildGroups(data.members, data.divisions, data.positions, { groupOrder, hiddenGroups }), [data, groupOrder, hiddenGroups]);
	const logos = useMemo(() => new Map(data.divisions.map((d) => [d.displayName, d.logo])), [data.divisions]);

	return {
		periods,
		period: data.period,
		groups,
		/** Logo divisi menurut namanya (kosong bila belum diunggah di tab Divisi) */
		logos,
		loading: query.isLoading,
		failed: query.isError,
		retry: () => void query.refetch(),
		retrying: query.isFetching,
	};
}
