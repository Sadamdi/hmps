import { apiRequest } from '@/lib/queryClient';
import { useTenant } from '@/lib/tenant-context';
import type { UiConfig } from '@shared/ui-config';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { buildGroups, sortPeriods, type OrgDivision, type OrgMember } from './organization';

type GroupConfig = Pick<UiConfig['structure'], 'groupOrder' | 'hiddenGroups' | 'defaultPeriod'>;

/** Pengurus satu periode yang sudah tersusun per divisi; dipakai semua bentuk halaman Kelembagaan. */
export function useOrganization(config: GroupConfig, pickedPeriod = '') {
	const { slug, isTenant } = useTenant();
	const scope = isTenant && slug ? slug : 'main';
	const periodsQuery = useQuery<string[]>({
		queryKey: [scope, '/api/organization/periods'],
		queryFn: async () => (await apiRequest('GET', '/api/organization/periods')).json(),
	});
	const periods = useMemo(() => sortPeriods(Array.isArray(periodsQuery.data) ? periodsQuery.data : []), [periodsQuery.data]);
	const period = [pickedPeriod, config.defaultPeriod].find((p) => p && periods.includes(p)) || periods[0] || '';
	const encoded = encodeURIComponent(period);

	const membersQuery = useQuery<OrgMember[]>({
		queryKey: [scope, '/api/organization/members', period],
		queryFn: async () => (await apiRequest('GET', `/api/organization/members?period=${encoded}`)).json(),
		enabled: !!period,
		placeholderData: (previous) => previous,
	});
	const divisionsQuery = useQuery<OrgDivision[]>({
		queryKey: [scope, '/api/organization/divisions', period],
		queryFn: async () => (await (await apiRequest('GET', `/api/organization/divisions/${encoded}`)).json()).data,
		enabled: !!period,
		placeholderData: (previous) => previous,
	});
	const positionsQuery = useQuery<{ name: string; order: number }[]>({
		queryKey: [scope, '/api/organization/positions', period],
		queryFn: async () => (await apiRequest('GET', `/api/organization/positions/${encoded}`)).json(),
		enabled: !!period,
		placeholderData: (previous) => previous,
	});

	const { groupOrder, hiddenGroups } = config;
	const groups = useMemo(
		() =>
			buildGroups(
				Array.isArray(membersQuery.data) ? membersQuery.data : [],
				Array.isArray(divisionsQuery.data) ? divisionsQuery.data : [],
				Array.isArray(positionsQuery.data) ? positionsQuery.data : [],
				{ groupOrder, hiddenGroups },
			),
		[membersQuery.data, divisionsQuery.data, positionsQuery.data, groupOrder, hiddenGroups],
	);
	const logos = useMemo(() => new Map((Array.isArray(divisionsQuery.data) ? divisionsQuery.data : []).map((d) => [d.displayName, d.logo])), [divisionsQuery.data]);

	return {
		periods,
		period,
		groups,
		/** Logo divisi menurut namanya (kosong bila belum diunggah di tab Divisi) */
		logos,
		loading: periodsQuery.isLoading || (!!period && (membersQuery.isLoading || divisionsQuery.isLoading)),
		failed: periodsQuery.isError || membersQuery.isError,
		retry: () => {
			void periodsQuery.refetch();
			if (period) void membersQuery.refetch();
		},
		retrying: periodsQuery.isFetching || membersQuery.isFetching,
	};
}
