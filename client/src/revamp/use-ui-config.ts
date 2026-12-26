import { useAuth } from '@/lib/auth';
import { useTenant } from '@/lib/tenant-context';
import { isNewUiActive, resolveUiConfig } from '@shared/ui-config';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { hasUiHint } from './ui-hint';

/** Pengaturan tampilan situs/komunitas yang sedang dibuka (memakai kueri `/api/settings` yang sudah ada). */
export function useUiConfig() {
	const { data, isLoading } = useQuery<{ uiConfig?: unknown }>({
		queryKey: ['/api/settings'],
		staleTime: 5 * 60 * 1000,
	});
	const { user } = useAuth();
	const { isTenant } = useTenant();
	const config = useMemo(() => resolveUiConfig(data?.uiConfig, isTenant), [data?.uiConfig, isTenant]);
	return { config, isNew: data ? isNewUiActive(config.display.version, !!user) : hasUiHint(), isLoading };
}
