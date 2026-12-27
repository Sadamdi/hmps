import { IntegrationCard } from '@/components/account/integration';
import { BannerEditor } from '@/components/dashboard/banner-editor';
import EmbedDomainReview, { useEmbedDomains } from '@/components/dashboard/embed-domain-review';
import { ConfirmDeleteAlertDialog } from '@/components/dashboard/confirm-delete-alert-dialog';
import { DashboardHintCard } from '@/components/dashboard/dashboard-hint-card';
import DashboardLayout from '@/components/dashboard/dashboard-layout';
import SocialFeedSettingsPanel from '@/components/dashboard/social-feed-settings-panel';
import { TenantOwnerDeleteAccountSection } from '@/components/dashboard/tenant-owner-delete-account-section';
import { UserProfileEditor } from '@/components/dashboard/user-profile-editor';
import { Button } from '@/components/ui/button';
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
	InputOTP,
	InputOTPGroup,
	InputOTPSlot,
} from '@/components/ui/input-otp';
import { Label } from '@/components/ui/label';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
// import { usePermissionGuardAny } from '@/hooks/use-permission-guard'; // Tidak digunakan lagi
import {
	HeroBannerContent,
	HeroDesktopText,
	HeroMobileSlideshow,
	HeroPersonContent,
	HeroPreviewCtx,
	HeroScrollIndicator,
	homeImageVersionSuffix,
	versionHomeImageUrls,
	type HeroPreviewOverrides,
} from '@/components/public/hero-renderer';
import { DEFAULT_IMAGE_URL } from '@/constants/default-image';
import { usePermissionRefresh } from '@/hooks/use-permission-refresh';
import { useToast } from '@/hooks/use-toast';
import { ActivityTemplates, logActivity } from '@/lib/activity-logger';
import { useAuth } from '@/lib/auth';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { ALL_IMAGE_ACCEPT } from '@/lib/image-accept';
import { useTenant } from '@/lib/tenant-context';
import {
	closestCenter,
	DndContext,
	KeyboardSensor,
	PointerSensor,
	useSensor,
	useSensors,
	type DragEndEvent,
} from '@dnd-kit/core';
import {
	arrayMove,
	horizontalListSortingStrategy,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
	Calendar,
	CheckCircle2,
	Copy,
	Database,
	Eye,
	EyeOff,
	Globe,
	GripVertical,
	Image,
	Laptop,
	Loader2,
	LogOut,
	Monitor,
	Plus,
	RotateCcw,
	Save,
	Settings,
	Shield,
	Smartphone,
	Trash2,
	Upload,
	Wand2,
	X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_EMBED_HOSTNAMES } from '../../../../shared/embed-default-hosts';
import {
	ALL_NAVBAR_ITEMS,
	withKaryaDefault,
	ALL_SECTION_BLOCKS,
	ALL_SUBITEM_BLOCKS,
	DEFAULT_HOME_CONFIG,
	DEFAULT_TENANT_HOME_CONFIG,
	TENANT_NAVBAR_ITEMS,
	TENANT_SECTION_BLOCKS,
	type HomeBlockItem,
	type HomeConfig,
	type HomeNavbarGroup,
	type HomeNavbarItem,
} from '../../../../shared/schema';
import { useOtpLinkPrefill } from '@/lib/otp-link-prefill';

const HomeImagesTab = lazy(() => import('./settings-beranda').then((m) => ({ default: m.HomeImagesTab })));
const VersionEditor = lazy(() => import('@/revamp/editors').then((m) => ({ default: m.VersionEditor })));
const HeroDisplayEditor = lazy(() => import('@/revamp/editors').then((m) => ({ default: m.HeroDisplayEditor })));
const MascotEditor = lazy(() => import('@/revamp/editors').then((m) => ({ default: m.MascotEditor })));
const MaintenanceEditor = lazy(() => import('@/revamp/editors').then((m) => ({ default: m.MaintenanceEditor })));
const DecorEditor = lazy(() => import('@/revamp/editors').then((m) => ({ default: m.DecorEditor })));
const HomeConfigTab = lazy(() => import('./settings-beranda').then((m) => ({ default: m.HomeConfigTab })));
const tabFallback = <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Memuat...</div>;

interface SiteSettings {
	siteName: string;
	siteTagline: string;
	siteDescription: string;
	navbarBrand: string;
	contactEmail: string;
	address: string;
	mapsLocationInput: string;
	mapsEmbedUrl: string;
	enableRegistration: boolean;
	maintenanceMode: boolean;
	footerText: string;
	eventsAutoScrollEnabled: boolean;
	mobileNavBubbleEnabled: boolean;
	driveVideoNativeProxyEnabled: boolean;
	feedbackSubmitEnabled: boolean;
	feedbackCardsEnabled: boolean;
	feedbackCardsAutoScrollEnabled: boolean;
	feedbackPublicTypeFilter: string;
	socialLinks: {
		facebook: string;
		tiktok: string;
		instagram: string;
		youtube: string;
	};
	links: {
		uinMalang: string;
		fakultasSainsTeknologi: string;
		jurusanTeknikInformatika: string;
		perpustakaan: string;
	};
	quickLinks?: Array<{ label: string; url: string }>;
	embedAllowedHosts?: string[];
}

interface MiddlewareSettings {
	allEnabled: boolean; // Master toggle for all middleware
	apiProtectionEnabled: boolean;
	apiRateLimitEnabled: boolean;
	ddosProtectionEnabled: boolean;
	sqlInjectionProtectionEnabled: boolean;
	noSqlInjectionProtectionEnabled: boolean;
	antiSpoofingProtectionEnabled: boolean;
	dnsLayerProtectionEnabled: boolean;
	portScanningProtectionEnabled: boolean;
	updatedBy: string;
	updatedAt?: Date;
	createdAt?: Date;
}

interface PasswordChangeData {
	newPassword: string;
	confirmPassword: string;
}

export default function SettingsPage() {
	const { user, hasSpecificPermission } = useAuth();
	const { isTenant, slug: tenantSlug } = useTenant();

	// Auto-refresh permissions every 5 seconds to catch role changes
	usePermissionRefresh();

	// Semua user yang sudah login bisa akses settings (minimal untuk profile)
	const hasSettingsAccess = true; // Tidak perlu permission guard karena semua user bisa akses profile
	const isPermissionLoading = false;

	// Check if user can edit settings
	const canEditSettings = hasSpecificPermission('settings.edit');

	// Check if user can view settings (not just profile)
	const canViewSettings = hasSpecificPermission('settings.view');

	// Home config permissions
	const canViewHomeConfig = hasSpecificPermission('home_settings.view');
	const canEditHomeConfig = hasSpecificPermission('home_settings.edit');
	const canViewSocialFeed = hasSpecificPermission('social_feed.view');
	const { toast } = useToast();
	const [activeTab, setActiveTab] = useState(
		canViewSettings
			? 'general'
			: canViewHomeConfig
				? 'home-config'
				: canViewSocialFeed
					? 'social-feed'
					: 'profile',
	);
	const [isResetting, setIsResetting] = useState(false);
	const [embedDialogOpen, setEmbedDialogOpen] = useState(false);
	/** Hasil allowlist pintar: host → keputusan (untuk penanda di daftar & ringkasan diblokir). */
	const { data: embedAnalysis } = useEmbedDomains('', '', canViewSettings);
	const embedAuto = new Map((embedAnalysis?.items ?? []).map((d) => [d.host, d]));
	const embedBlockedCount = embedAnalysis?.counts?.blocked ?? 0;
	const [embedHostsResetConfirmOpen, setEmbedHostsResetConfirmOpen] = useState(false);
	const [resetAllSettingsConfirmOpen, setResetAllSettingsConfirmOpen] = useState(false);

	// Update activeTab when permissions change or tenant context prevents certain tabs
	useEffect(() => {
		if (
			!canViewSettings &&
			activeTab !== 'profile' &&
			activeTab !== 'home-config' &&
			activeTab !== 'social-feed'
		) {
			setActiveTab(
				canViewHomeConfig
					? 'home-config'
					: canViewSocialFeed
						? 'social-feed'
						: 'profile',
			);
		}
		if (isTenant && activeTab === 'middleware') {
			setActiveTab(canViewSettings ? 'general' : 'profile');
		}
	}, [canViewSettings, canViewHomeConfig, canViewSocialFeed, activeTab, isTenant]);

	// Password change form
	const [passwordData, setPasswordData] = useState<PasswordChangeData>({
		newPassword: '',
		confirmPassword: '',
	});
	const [showNew, setShowNew] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);
	const [showRevokeDialog, setShowRevokeDialog] = useState(false);
	const [showBackupDialog, setShowBackupDialog] = useState(false);

	// Restore backup state (owner-only)
	const [showRestoreDialog, setShowRestoreDialog] = useState(false);
	const [restoreSnapshotKey, setRestoreSnapshotKey] = useState('');
	const [restoreOtpStep, setRestoreOtpStep] = useState<'confirm' | 'otp'>(
		'confirm',
	);
	const [restoreChallengeId, setRestoreChallengeId] = useState('');
	const [restoreOtpCode, setRestoreOtpCode] = useState('');

	// OTP flow state for change password
	const [pwOtpStep, setPwOtpStep] = useState<'form' | 'otp'>('form');
	const [pwChallengeId, setPwChallengeId] = useState('');
	const [pwOtpCode, setPwOtpCode] = useState('');
	const [pwOtpLoading, setPwOtpLoading] = useState(false);
	// Link verifikasi di email → kode terisi otomatis
	useOtpLinkPrefill('change_password', pwChallengeId, setPwOtpCode);
	useOtpLinkPrefill('restore_backup', restoreChallengeId, setRestoreOtpCode);

	// Sessions polling (heartbeat) every 15s to trigger 401 handling automatically
	useEffect(() => {
		const id = setInterval(async () => {
			try {
				await fetch('/api/auth/me', {
					credentials: 'include',
					cache: 'no-store',
				});
			} catch {}
		}, 15000);
		return () => clearInterval(id);
	}, []);

	// Check if user can manage animations
	const canManageAnimations = hasSpecificPermission('settings.animations');

	// Create default settings
	const defaultSettings: SiteSettings = {
		siteName: 'HMTI UIN Malang',
		siteTagline: 'Salam Satu Saudara Informatika',
		siteDescription:
			'Himpunan Mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang',
		navbarBrand: 'HMTI',
		contactEmail: 'himatif.encoder@gmail.com',
		address:
			'Gedung Fakultas Sains dan Teknologi UIN Malang, Jl. Gajayana No.50, Malang',
		mapsLocationInput: '',
		mapsEmbedUrl: '',
		embedAllowedHosts: [],
		enableRegistration: false,
		maintenanceMode: false,
		eventsAutoScrollEnabled: true,
		mobileNavBubbleEnabled: false,
		driveVideoNativeProxyEnabled: true,
		feedbackSubmitEnabled: true,
		feedbackCardsEnabled: true,
		feedbackCardsAutoScrollEnabled: true,
		feedbackPublicTypeFilter: 'all',
		footerText:
			'© 2023 Himpunan Mahasiswa Teknik Informatika UIN Malang. All rights reserved.',
		socialLinks: {
			facebook: 'https://www.facebook.com/himatif.encoder/',
			tiktok: 'https://www.tiktok.com/@himatif.encoder',
			instagram: 'https://www.instagram.com/himatif.encoder/',
											youtube: 'https://www.youtube.com/@HimatifEncoder',
		},
		links: {
			uinMalang: 'https://uin-malang.ac.id/',
			fakultasSainsTeknologi: 'https://saintek.uin-malang.ac.id/',
			jurusanTeknikInformatika: 'https://informatika.uin-malang.ac.id/',
			perpustakaan: 'https://library.uin-malang.ac.id/',
		},
		quickLinks: [
			{ label: 'UIN Malang', url: 'https://uin-malang.ac.id/' },
			{ label: 'Fakultas Sains dan Teknologi', url: 'https://saintek.uin-malang.ac.id/' },
			{ label: 'Jurusan Teknik Informatika', url: 'https://informatika.uin-malang.ac.id/' },
			{ label: 'Perpustakaan', url: 'https://library.uin-malang.ac.id/' },
		],
	};

	// Fetch settings
	const {
		data: settings,
		isLoading,
		refetch: refetchSettings,
	} = useQuery({
		queryKey: ['/api/settings'],
		placeholderData: isTenant ? undefined : defaultSettings,
		staleTime: 0, // Always fetch fresh data
		refetchOnWindowFocus: true, // Refetch when window gets focus
		refetchOnMount: true,
	});

	// Fetch middleware settings (owner only)
	const {
		data: middlewareSettings,
		isLoading: isMiddlewareLoading,
		refetch: refetchMiddlewareSettings,
	} = useQuery({
		queryKey: ['/api/settings/middleware'],
		enabled: user?.role === 'owner',
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchOnMount: true,
	});

	// Fetch available backups (owner only, when security tab)
	const { data: backupsList = [] } = useQuery<{ key: string; label: string }[]>(
		{
			queryKey: ['/api/backups/monthly', isTenant ? tenantSlug : 'main'],
			enabled: user?.role === 'owner' && activeTab === 'security',
			staleTime: 60 * 1000,
		},
	);

	const restoreRequestOtpMut = useMutation({
		mutationFn: async () => {
			const res = await apiRequest(
				'POST',
				'/api/backups/restore/request-otp',
				{},
			);
			return (await res.json()) as { challengeId: string };
		},
		onSuccess: (data) => {
			setRestoreChallengeId(data.challengeId);
			setRestoreOtpStep('otp');
			toast({
				title: 'OTP dikirim ke email',
				description: 'Masukkan kode untuk konfirmasi.',
			});
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err?.message || 'Gagal mengirim OTP',
				variant: 'destructive',
			});
		},
	});

	const restoreConfirmMut = useMutation({
		mutationFn: async () => {
			await apiRequest('POST', '/api/backups/restore/confirm', {
				snapshotKey: restoreSnapshotKey,
				challengeId: restoreChallengeId,
				code: restoreOtpCode,
			});
		},
		onSuccess: () => {
			toast({
				title: 'Berhasil',
				description: isTenant
					? 'Database komunitas berhasil di-restore dari backup.'
					: 'Database berhasil di-restore dari backup.',
			});
			setShowRestoreDialog(false);
			setRestoreOtpStep('confirm');
			setRestoreOtpCode('');
			setRestoreChallengeId('');
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			queryClient.invalidateQueries({ queryKey: ['/api/backups/monthly'] });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err?.message || 'Restore gagal',
				variant: 'destructive',
			});
		},
	});

	const backupNowMut = useMutation({
		mutationFn: async () => {
			const res = await apiRequest('POST', '/api/backups/now', {});
			return (await res.json()) as { message: string; scope: string; snapshotKey: string; replaced: boolean };
		},
		onSuccess: (data) => {
			const scopeLabel = data.scope === 'tenant' ? 'Komunitas' : 'Main Website';
			const keyParts = data.snapshotKey?.split('_');
			const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
			const keyLabel = keyParts?.length === 2
				? `${monthNames[parseInt(keyParts[1], 10) - 1] || keyParts[1]} ${keyParts[0]}`
				: data.snapshotKey;
			toast({
				title: `Backup ${scopeLabel} Berhasil`,
				description: `Snapshot ${keyLabel}${data.replaced ? ' (override)' : ''} tersimpan.`,
			});
			setShowBackupDialog(false);
			queryClient.invalidateQueries({ queryKey: ['/api/backups/monthly'] });
		},
		onError: (err: any) => {
			const raw = err?.message || 'Gagal melakukan backup';
			const friendly = raw.includes('too long')
				? 'Nama database backup terlalu panjang. Hubungi administrator.'
				: raw.includes('not configured')
					? 'Backup cluster belum dikonfigurasi.'
					: raw;
			toast({
				title: 'Backup Gagal',
				description: friendly,
				variant: 'destructive',
			});
		},
	});

	const [formData, setFormData] = useState<SiteSettings>(defaultSettings);

	/** Gabungan domain bawaan + tambahan (untuk tampilan ringkas & dialog embed). */
	const effectiveEmbedHostnames = useMemo(() => {
		const extra = (formData.embedAllowedHosts ?? [])
			.map((h) => h.trim().toLowerCase())
			.filter(Boolean);
		return Array.from(new Set([...DEFAULT_EMBED_HOSTNAMES, ...extra])).sort((a, b) =>
			a.localeCompare(b),
		);
	}, [formData.embedAllowedHosts]);

	// Middleware settings state
	const [middlewareFormData, setMiddlewareFormData] =
		useState<MiddlewareSettings>({
			allEnabled: true,
			apiProtectionEnabled: true,
			apiRateLimitEnabled: true,
			ddosProtectionEnabled: true,
			sqlInjectionProtectionEnabled: true,
			noSqlInjectionProtectionEnabled: true,
			antiSpoofingProtectionEnabled: true,
			dnsLayerProtectionEnabled: true,
			portScanningProtectionEnabled: true,
			updatedBy: '',
			updatedAt: new Date(),
			createdAt: new Date(),
		} as MiddlewareSettings);

	// Update form data when settings are loaded
	useEffect(() => {
		if (settings) {
			// Deep copy to avoid mutation issues
			const settingsCopy = JSON.parse(JSON.stringify(settings));

			// Ensure socialLinks exists
			if (!settingsCopy.socialLinks) {
				settingsCopy.socialLinks = {
					facebook: '',
					tiktok: '',
					instagram: '',
					youtube: '',
				};
			}

			// Ensure links exists
			if (!settingsCopy.links) {
				settingsCopy.links = {
					uinMalang: 'https://uin-malang.ac.id/',
					fakultasSainsTeknologi: 'https://saintek.uin-malang.ac.id/',
					jurusanTeknikInformatika: 'https://informatika.uin-malang.ac.id/',
					perpustakaan: 'https://library.uin-malang.ac.id/',
				};
			}

			// Migrate old links format → quickLinks array
			if (!settingsCopy.quickLinks || !settingsCopy.quickLinks.length) {
				const oldLinks = settingsCopy.links;
				const labelMap: Record<string, string> = {
					uinMalang: 'UIN Malang',
					fakultasSainsTeknologi: 'Fakultas Sains dan Teknologi',
					jurusanTeknikInformatika: 'Jurusan Teknik Informatika',
					perpustakaan: 'Perpustakaan',
				};
				settingsCopy.quickLinks = Object.entries(oldLinks)
					.filter(([, url]) => url)
					.map(([key, url]) => ({ label: labelMap[key] || key, url: url as string }));
			}

			setFormData(settingsCopy);
		}
	}, [settings]);

	// Update middleware form data when middleware settings are loaded
	useEffect(() => {
		if (middlewareSettings) {
			const middlewareData = middlewareSettings as any; // Type assertion untuk menghindari masalah inference

			// Load data from server
			const loadedData = {
				allEnabled: Boolean(middlewareData.allEnabled ?? true),
				apiProtectionEnabled: Boolean(
					middlewareData.apiProtectionEnabled ?? true,
				),
				apiRateLimitEnabled: Boolean(
					middlewareData.apiRateLimitEnabled ?? true,
				),
				ddosProtectionEnabled: Boolean(
					middlewareData.ddosProtectionEnabled ?? true,
				),
				sqlInjectionProtectionEnabled: Boolean(
					middlewareData.sqlInjectionProtectionEnabled ?? true,
				),
				noSqlInjectionProtectionEnabled: Boolean(
					middlewareData.noSqlInjectionProtectionEnabled ?? true,
				),
				antiSpoofingProtectionEnabled: Boolean(
					middlewareData.antiSpoofingProtectionEnabled ?? true,
				),
				dnsLayerProtectionEnabled: Boolean(
					middlewareData.dnsLayerProtectionEnabled ?? true,
				),
				portScanningProtectionEnabled: Boolean(
					middlewareData.portScanningProtectionEnabled ?? true,
				),
				updatedBy: middlewareData.updatedBy || (user ? user._id : ''),
				updatedAt: middlewareData.updatedAt
					? new Date(middlewareData.updatedAt)
					: new Date(),
				createdAt: middlewareData.createdAt
					? new Date(middlewareData.createdAt)
					: new Date(),
			};

			// Sync allEnabled with individual toggles if needed
			const individualToggles = [
				'apiProtectionEnabled',
				'apiRateLimitEnabled',
				'ddosProtectionEnabled',
				'sqlInjectionProtectionEnabled',
				'noSqlInjectionProtectionEnabled',
				'antiSpoofingProtectionEnabled',
				'dnsLayerProtectionEnabled',
				'portScanningProtectionEnabled',
			];

			const firstToggleValue = loadedData.apiProtectionEnabled;
			const allSame = individualToggles.every(
				(toggle) =>
					loadedData[toggle as keyof MiddlewareSettings] === firstToggleValue,
			);

			// Update allEnabled if all toggles are the same
			if (allSame) {
				loadedData.allEnabled = firstToggleValue;
			}

			setMiddlewareFormData(loadedData);
		}
	}, [middlewareSettings, user]);

	// Update settings mutation
	const updateSettingsMutation = useMutation({
		mutationFn: async (data: SiteSettings) => {
			const response = await apiRequest('PUT', '/api/settings', data);
			const responseData = await response.json();
			return responseData;
		},
		onSuccess: async (data) => {
			// Immediately update the settings data in the cache
			queryClient.setQueryData(['/api/settings'], data);
			// Keep form state aligned with server response to avoid UI rollback.
			setFormData(JSON.parse(JSON.stringify(data)));

			// Also invalidate the query to ensure data consistency
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });

			// Log activity
			try {
				const settingSection =
					activeTab === 'general'
						? 'General'
						: activeTab === 'contact'
							? 'Contact & Social Media'
							: activeTab === 'links'
								? 'Links'
								: activeTab === 'security'
									? 'Security'
									: activeTab === 'profile'
										? 'Profile'
										: 'Settings';
				await logActivity(ActivityTemplates.settingsUpdated(settingSection));
			} catch (error) {
				console.warn('Failed to log settings activity:', error);
			}

			toast({
				title: 'Settings Updated',
				description: 'Your changes have been saved successfully.',
			});
		},
		onError: () => {
			toast({
				title: 'Update Failed',
				description: 'There was a problem updating the settings.',
				variant: 'destructive',
			});
		},
	});

	// Update middleware settings mutation
	const updateMiddlewareSettingsMutation = useMutation({
		mutationFn: async (data: MiddlewareSettings) => {
			const response = await apiRequest(
				'PUT',
				'/api/settings/middleware',
				data,
			);
			const responseData = await response.json();
			return responseData;
		},
		onSuccess: async (data) => {
			// Update the middleware settings data in the cache
			queryClient.setQueryData(['/api/settings/middleware'], data);

			// Force refetch to ensure UI is updated
			refetchMiddlewareSettings();

			// Force refresh middleware settings queries across the app
			queryClient.refetchQueries({ queryKey: ['/api/settings/middleware'] });

			// Log activity
			try {
				await logActivity({
					type: 'settings',
					action: 'update',
					title: 'Middleware settings diubah',
					description: 'Pengaturan middleware keamanan telah diubah',
				});
			} catch (error) {
				console.warn('Failed to log middleware settings activity:', error);
			}

			toast({
				title: 'Middleware Settings Updated',
				description:
					'Middleware security settings have been updated successfully.',
			});
		},
		onError: () => {
			toast({
				title: 'Update Failed',
				description: 'There was a problem updating the middleware settings.',
				variant: 'destructive',
			});
		},
	});

	// Request OTP for change password
	const requestPasswordOtp = async () => {
		if (passwordData.newPassword !== passwordData.confirmPassword) {
			toast({
				title: 'Error',
				description: 'New passwords do not match.',
				variant: 'destructive',
			});
			return;
		}
		if (passwordData.newPassword.length < 8) {
			toast({
				title: 'Error',
				description: 'Password should be at least 8 characters long.',
				variant: 'destructive',
			});
			return;
		}
		setPwOtpLoading(true);
		try {
			const res = await fetch('/api/auth/change-password/request-otp', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				credentials: 'include',
			});
			const data = await res.json();
			if (!res.ok) {
				const retryInfo = data.retryAfterSeconds
					? ` (tunggu ${data.retryAfterSeconds} detik)`
					: '';
				toast({
					title: 'Error',
					description: (data.message || 'Gagal mengirim OTP') + retryInfo,
					variant: 'destructive',
				});
				return;
			}
			if (data.challengeId) setPwChallengeId(data.challengeId);
			setPwOtpStep('otp');
			toast({
				title: 'OTP Dikirim',
				description: 'Cek email Anda untuk kode OTP.',
			});
		} catch {
			toast({
				title: 'Error',
				description: 'Gagal mengirim OTP',
				variant: 'destructive',
			});
		} finally {
			setPwOtpLoading(false);
		}
	};

	// Confirm change password with OTP
	const changePasswordMutation = useMutation({
		mutationFn: async (
			data: PasswordChangeData & { challengeId: string; otpCode: string },
		) => {
			const res = await fetch('/api/auth/change-password/confirm', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				credentials: 'include',
				body: JSON.stringify({
					challengeId: data.challengeId,
					otpCode: data.otpCode,
					newPassword: data.newPassword,
				}),
			});
			const result = await res.json();
			if (!res.ok) throw new Error(result.message || 'Gagal mengubah password');
			return result;
		},
		onSuccess: async () => {
			try {
				await logActivity({
					type: 'settings',
					action: 'update',
					title: 'Password diubah',
					description: 'User mengubah password akun',
				});
			} catch (error) {
				console.warn('Failed to log password change activity:', error);
			}

			toast({
				title: 'Password Changed',
				description: 'Your password has been updated successfully.',
			});

			setPasswordData({ newPassword: '', confirmPassword: '' });
			setPwOtpStep('form');
			setPwOtpCode('');
			setPwChallengeId('');
			queryClient.invalidateQueries({ queryKey: ['/api/auth/me'] });
		},
		onError: (error: any) => {
			toast({
				title: 'Password Change Failed',
				description:
					error.message || 'There was a problem changing your password.',
				variant: 'destructive',
			});
		},
	});

	// Revoke all sessions mutation
	const revokeSessionsMutation = useMutation({
		mutationFn: async () => {
			return await apiRequest('POST', '/api/auth/revoke-all-sessions');
		},
		onSuccess: async () => {
			toast({
				title: 'All Sessions Revoked',
				description:
					'You have been logged out from all devices. Please log in again.',
			});

			// Clear all cached data
			queryClient.clear();

			// Redirect to login page
			window.location.href = '/login';
		},
		onError: (error: any) => {
			toast({
				title: 'Revoke Sessions Failed',
				description:
					error.message || 'There was a problem revoking your sessions.',
				variant: 'destructive',
			});
		},
	});

	// Handle input changes
	const handleInputChange = (
		e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => {
		if (!formData) return;

		const { name, value } = e.target;
		if (name.includes('.')) {
			const [parent, child] = name.split('.');

			if (parent === 'socialLinks') {
				setFormData({
					...formData,
					socialLinks: {
						...formData.socialLinks,
						[child]: value,
					},
				});
			} else if (parent === 'links') {
				setFormData({
					...formData,
					links: {
						...formData.links,
						[child]: value,
					},
				});
			} else {
				// Handle other nested properties if needed in the future
				setFormData({
					...formData,
					[parent]: {
						...(formData[parent as keyof SiteSettings] as any),
						[child]: value,
					},
				});
			}
		} else {
			setFormData({
				...formData,
				[name]: value,
			});
		}
	};

	// Handle switch changes
	const handleSwitchChange = (field: string, value: boolean) => {
		if (!formData) return;
		setFormData({
			...formData,
			[field]: value,
		});
	};

	// Handle middleware switch changes
	const handleMiddlewareSwitchChange = (field: string, value: boolean) => {
		if (field === 'allEnabled') {
			// When master toggle changes, update all individual toggles
			setMiddlewareFormData({
				...middlewareFormData,
				allEnabled: value,
				apiProtectionEnabled: value,
				apiRateLimitEnabled: value,
				ddosProtectionEnabled: value,
				sqlInjectionProtectionEnabled: value,
				noSqlInjectionProtectionEnabled: value,
				antiSpoofingProtectionEnabled: value,
				dnsLayerProtectionEnabled: value,
				portScanningProtectionEnabled: value,
			});
		} else {
			// For individual toggles, update the specific field and sync allEnabled
			const updatedData = {
				...middlewareFormData,
				[field]: value,
			};

			// Calculate allEnabled based on whether all toggles are the same
			type MiddlewareToggleKey = Exclude<
				keyof MiddlewareSettings,
				'allEnabled' | 'updatedBy' | 'updatedAt' | 'createdAt'
			>;
			const individualToggles: MiddlewareToggleKey[] = [
				'apiProtectionEnabled',
				'apiRateLimitEnabled',
				'ddosProtectionEnabled',
				'sqlInjectionProtectionEnabled',
				'noSqlInjectionProtectionEnabled',
				'antiSpoofingProtectionEnabled',
				'dnsLayerProtectionEnabled',
				'portScanningProtectionEnabled',
			];

			// Check if all toggles have the same value
			const firstToggleValue = updatedData[individualToggles[0]];
			const allSame = individualToggles.every(
				(toggle) => updatedData[toggle] === firstToggleValue,
			);

			// Update state with synced allEnabled
			setMiddlewareFormData({
				...updatedData,
				allEnabled: allSame ? Boolean(firstToggleValue) : false, // Set to false if not all same
			});
		}
	};

	// Handle password input changes
	const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const { name, value } = e.target;
		setPasswordData((prev) => ({
			...prev,
			[name]: value,
		}));
	};

	// Save settings
	const saveSettings = async () => {
		if (!formData) return;
		await updateSettingsMutation.mutateAsync(formData);
	};

	/** Dialog domain embed: Tutup = simpan ke server (sama payload dengan Simpan perubahan) lalu tutup. */
	const closeEmbedDialogAndSave = async () => {
		if (!formData) {
			setEmbedDialogOpen(false);
			return;
		}
		if (!canEditSettings) {
			setEmbedDialogOpen(false);
			return;
		}
		try {
			await updateSettingsMutation.mutateAsync(formData);
			setEmbedDialogOpen(false);
		} catch {
			// toast dari onError mutation
		}
	};

	// Save middleware settings
	const saveMiddlewareSettings = async () => {
		if (!user) return;

		// Ensure all required fields are present and have valid values
		const updatedFormData = {
			allEnabled: Boolean(middlewareFormData.allEnabled),
			apiProtectionEnabled: Boolean(middlewareFormData.apiProtectionEnabled),
			apiRateLimitEnabled: Boolean(middlewareFormData.apiRateLimitEnabled),
			ddosProtectionEnabled: Boolean(middlewareFormData.ddosProtectionEnabled),
			sqlInjectionProtectionEnabled: Boolean(
				middlewareFormData.sqlInjectionProtectionEnabled,
			),
			noSqlInjectionProtectionEnabled: Boolean(
				middlewareFormData.noSqlInjectionProtectionEnabled,
			),
			antiSpoofingProtectionEnabled: Boolean(
				middlewareFormData.antiSpoofingProtectionEnabled,
			),
			dnsLayerProtectionEnabled: Boolean(
				middlewareFormData.dnsLayerProtectionEnabled,
			),
			portScanningProtectionEnabled: Boolean(
				middlewareFormData.portScanningProtectionEnabled,
			),
			updatedBy: user._id, // Always use current user ID
		};

		await updateMiddlewareSettingsMutation.mutateAsync(updatedFormData);
	};

	// Change password: step 1 = request OTP, step 2 = confirm with OTP
	const changePassword = async () => {
		if (pwOtpStep === 'form') {
			await requestPasswordOtp();
		} else {
			if (pwOtpCode.length !== 6) {
				toast({
					title: 'Error',
					description: 'Masukkan 6 digit kode OTP.',
					variant: 'destructive',
				});
				return;
			}
			await changePasswordMutation.mutateAsync({
				...passwordData,
				challengeId: pwChallengeId,
				otpCode: pwOtpCode,
			});
		}
	};

	// Reset settings to default
	const resetToDefault = async () => {
		setIsResetting(true);
		try {
			const defaultSettings = await apiRequest(
				'POST',
				'/api/settings/reset',
				{},
			);

			// Log activity
			try {
				await logActivity({
					type: 'settings',
					action: 'update',
					title: 'Settings direset ke default',
					description: 'Semua pengaturan dikembalikan ke nilai default',
				});
			} catch (error) {
				console.warn('Failed to log reset activity:', error);
			}

			toast({
				title: 'Settings Reset',
				description: 'Settings have been reset to default values.',
			});

			// Update cache with the new default settings
			queryClient.setQueryData(['/api/settings'], defaultSettings);

			// Also make sure we refetch
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });

			// Update formData with the new values
			if (defaultSettings) {
				setFormData(JSON.parse(JSON.stringify(defaultSettings)));
			}
		} catch (error) {
			toast({
				title: 'Reset Failed',
				description: 'There was a problem resetting the settings.',
				variant: 'destructive',
			});
		} finally {
			setIsResetting(false);
		}
	};

	// Show loading jika permission masih loading
	if (isPermissionLoading) {
		return (
			<DashboardLayout
				title="Settings"
				pageContextExtra={{ pageData: { settingsTab: activeTab } }}>
				<div className="flex items-center justify-center h-64">
					<div className="flex items-center space-x-2">
						<Loader2 className="h-6 w-6 animate-spin" />
						<span>Memuat izin...</span>
					</div>
				</div>
			</DashboardLayout>
		);
	}

	// Redirect sudah dihandle di usePermissionGuard
	// Tapi tetap return early untuk safety
	if (!hasSettingsAccess) {
		return null;
	}

	return (
		<DashboardLayout
			title="Settings"
			pageContextExtra={{ pageData: { settingsTab: activeTab } }}>
			<div className="mb-6">
				<h1 className="text-2xl font-bold">
					{canViewSettings ? 'Site Settings' : 'Account Settings'}
				</h1>
				<p className="text-muted-foreground mt-1">
					{canViewSettings
						? canEditSettings
							? 'Manage your website configuration'
							: 'View website configuration (read-only mode)'
						: 'Manage your account'}
				</p>
				{!canEditSettings && canViewSettings && (
					<div className="mt-2 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
						<p className="text-sm text-yellow-800">
							<strong>Read-only mode:</strong> You can view settings but cannot
							make changes. Contact your administrator for edit permissions.
						</p>
					</div>
				)}
			</div>

			<Tabs
				value={activeTab}
				onValueChange={setActiveTab}>
				<TabsList className="mb-6">
					{canViewSettings && (
						<TabsTrigger value="general">General</TabsTrigger>
					)}
					{canViewSettings && (
						<TabsTrigger value="appearance">Appearance</TabsTrigger>
					)}
					{canViewSettings && (
						<TabsTrigger value="contact">Contact</TabsTrigger>
					)}
					{canViewSettings && <TabsTrigger value="links">Links</TabsTrigger>}
					{canViewSettings && (
						<TabsTrigger value="security">Security</TabsTrigger>
					)}
					{canViewSettings && (
						<TabsTrigger value="home-images">Home Images</TabsTrigger>
					)}
					{(canViewHomeConfig || canEditHomeConfig) && (
						<TabsTrigger value="home-config">Beranda</TabsTrigger>
					)}
					{(canViewHomeConfig || canEditHomeConfig) && (
						<TabsTrigger value="tampilan">Tampilan</TabsTrigger>
					)}
					{canViewSocialFeed && (
						<TabsTrigger value="social-feed">Media Sosial Beranda</TabsTrigger>
					)}
					{!isTenant && user && user.role === 'owner' && (
						<TabsTrigger value="middleware">Middleware</TabsTrigger>
					)}
					<TabsTrigger value="profile">Profile</TabsTrigger>
				</TabsList>

				{(isLoading &&
					activeTab !== 'middleware' &&
					activeTab !== 'home-config' &&
					activeTab !== 'social-feed') ||
				(!formData &&
					activeTab !== 'middleware' &&
					activeTab !== 'home-config' &&
					activeTab !== 'social-feed') ||
				(isMiddlewareLoading &&
					activeTab === 'middleware' &&
					!middlewareSettings) ? (
					<div className="flex justify-center items-center h-64">
						<Loader2 className="h-8 w-8 animate-spin text-primary" />
					</div>
				) : (
					<>
						<TabsContent value="general">
							<div className="space-y-4">
							<DashboardHintCard
								title="Panduan: Pengaturan umum"
								variant="blue"
								storageKey="settings-tab-general"
								description="Site Name, Navbar Brand, Tagline, Deskripsi, dan Footer mengisi identitas situs di banyak halaman. Nilai disimpan lewat API pengaturan; kosongkan tidak disarankan untuk nama situs.">
								<ul className="list-disc list-inside space-y-1.5 text-sm">
									<li>
										<strong>Langkah</strong>: ubah field → scroll ke tombol <strong>Simpan</strong> di halaman Settings (atau alur simpan yang sama) → tunggu konfirmasi sukses.
									</li>
									<li>
										<strong>Contoh valid</strong>: Site Name <code className="text-xs bg-muted px-1 rounded">Himpunan Mahasiswa TI</code>; Navbar Brand lebih pendek jika perlu; tagline satu kalimat; deskripsi 1–3 kalimat tanpa data rahasia.
									</li>
									<li>
										<strong>Contoh tidak valid</strong>: menyimpan tanpa izin <code className="text-xs bg-muted px-1 rounded">settings.edit</code> (field abu-abu); string sangat panjang yang memecahkan layout—pendekkan.
									</li>
									<li>
										<strong>Jika gagal</strong>: cek toast; pastikan tidak ada karakter yang memutus JSON jika Anda paste dari dokumen luar; coba lagi setelah refresh.
									</li>
									<li>
										<strong>Izin</strong>: <code className="text-xs bg-muted px-1 rounded">settings.edit</code> untuk mengubah field di tab ini.
									</li>
								</ul>
							</DashboardHintCard>
							<Card>
								<CardHeader>
									<CardTitle>General Settings</CardTitle>
									<CardDescription>
										Basic information about your website
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									<div className="space-y-2">
										<Label htmlFor="siteName">Site Name</Label>
										<Input
											id="siteName"
											name="siteName"
											value={formData.siteName}
											onChange={handleInputChange}
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="navbarBrand">Navbar Brand</Label>
										<Input
											id="navbarBrand"
											name="navbarBrand"
											value={formData.navbarBrand}
											onChange={handleInputChange}
											disabled={!canEditSettings}
										/>
										<p className="text-sm text-muted-foreground">
											Text displayed in the navigation bar
										</p>
									</div>

									<div className="space-y-2">
										<Label htmlFor="siteTagline">Tagline</Label>
										<Input
											id="siteTagline"
											name="siteTagline"
											value={formData.siteTagline}
											onChange={handleInputChange}
											disabled={!canEditSettings}
										/>
										<p className="text-sm text-muted-foreground">
											Displayed on the homepage hero section
										</p>
									</div>
									<div className="space-y-2">
										<Label htmlFor="siteDescription">Site Description</Label>
										<Textarea
											id="siteDescription"
											name="siteDescription"
											value={formData.siteDescription}
											onChange={handleInputChange}
											rows={3}
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="footerText">Footer Text</Label>
										<Input
											id="footerText"
											name="footerText"
											value={formData.footerText}
											onChange={handleInputChange}
											disabled={!canEditSettings}
										/>
									</div>
								</CardContent>
							</Card>
							</div>
						</TabsContent>

						<TabsContent value="appearance">
							<div className="space-y-4">
							<DashboardHintCard
								title="Panduan: Tampilan & perilaku"
								variant="blue"
								storageKey="settings-tab-appearance"
								description="Switch di sini mengontrol auto-scroll section event di beranda. Pengaturan tombol dan kartu feedback di footer dipindah ke halaman Saran &amp; Kritik (izin feedback.manage).">
								<ul className="list-disc list-inside space-y-1.5 text-sm">
									<li>
										<strong>Langkah</strong>: atur switch event → simpan halaman Settings → uji beranda sebagai pengunjung.
									</li>
									<li>
										<strong>Contoh valid</strong>: auto-scroll ON untuk pameran event di halaman utama.
									</li>
									<li>
										<strong>Contoh tidak valid</strong>: menggeser switch tanpa izin <code className="text-xs bg-muted px-1 rounded">settings.animations</code> (tetap nonaktif).
									</li>
									<li>
										<strong>Jika tidak berubah di publik</strong>: hard refresh (Ctrl+F5); pastikan simpan sukses; cek cache CDN jika ada.
									</li>
									<li>
										<strong>Izin</strong>: <code className="text-xs bg-muted px-1 rounded">settings.animations</code> untuk switch di tab ini.
									</li>
								</ul>
							</DashboardHintCard>
							<Card>
								<CardHeader>
									<CardTitle>Appearance Settings</CardTitle>
									<CardDescription>
										Customize how your website looks and behaves
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
										<div className="min-w-0">
											<Label htmlFor="eventsAutoScrollEnabled">
												Event Section: Auto-scroll
											</Label>
											<p className="text-sm text-muted-foreground">
												Aktifkan animasi scroll otomatis (marquee) pada section
												event di halaman utama
											</p>
										</div>
										<Switch
											className="flex-shrink-0"
											id="eventsAutoScrollEnabled"
											checked={formData.eventsAutoScrollEnabled ?? true}
											onCheckedChange={(checked) =>
												handleSwitchChange('eventsAutoScrollEnabled', checked)
											}
											disabled={!canManageAnimations}
										/>
									</div>
									{!canManageAnimations && (
										<p className="text-xs text-muted-foreground">
											Kamu tidak memiliki permission{' '}
											<strong>settings.animations</strong> untuk mengubah
											pengaturan animasi. Hubungi owner/admin.
										</p>
									)}
									<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t pt-4">
										<fieldset className="min-w-0 flex-1" disabled={!canManageAnimations}>
											<legend className="text-sm font-medium">Menu di HP</legend>
											<div className="mt-2 grid gap-2 sm:grid-cols-2">
												{([[false, 'Bilah bawah', 'Menu utama selalu terlihat di bawah layar, sisanya di laci samping, sama seperti dashboard.'], [true, 'Tombol melayang', 'Satu tombol yang bisa digeser, membuka daftar menu di sisi layar.']] as const).map(([bubble, label, hint]) => (
													<label key={label} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
														<input type="radio" name="mobileNavBubbleEnabled" className="mt-1 accent-primary" checked={(formData.mobileNavBubbleEnabled ?? false) === bubble} onChange={() => handleSwitchChange('mobileNavBubbleEnabled', bubble)} />
														<span className="min-w-0">
															<span className="block text-sm font-medium">{label}</span>
															<span className="block text-sm text-muted-foreground">{hint}</span>
														</span>
													</label>
												))}
											</div>
										</fieldset>
									</div>
									{!canManageAnimations && (
										<p className="text-xs text-muted-foreground">
											Kamu tidak memiliki permission{' '}
											<strong>settings.animations</strong> untuk mengubah
											gaya menu navigasi mobile. Hubungi owner/admin.
										</p>
									)}
									<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t pt-4">
										<div className="min-w-0">
											<Label htmlFor="driveVideoNativeProxyEnabled">
												Video Google Drive: Player Native
											</Label>
											<p className="text-sm text-muted-foreground">
												Coba putar video Google Drive lewat player video
												bawaan situs (via proxy server) alih-alih iframe
												Google langsung — mengatasi player Google yang
												kadang rusak di HP asli. Kalau gagal untuk file
												tertentu, otomatis kembali ke iframe Google seperti
												biasa. Matikan untuk menghemat bandwidth server jika
												diperlukan.
											</p>
										</div>
										<Switch
											className="flex-shrink-0"
											id="driveVideoNativeProxyEnabled"
											checked={formData.driveVideoNativeProxyEnabled ?? true}
											onCheckedChange={(checked) =>
												handleSwitchChange(
													'driveVideoNativeProxyEnabled',
													checked,
												)
											}
											disabled={!canManageAnimations}
										/>
									</div>
									{!canManageAnimations && (
										<p className="text-xs text-muted-foreground">
											Kamu tidak memiliki permission{' '}
											<strong>settings.animations</strong> untuk mengubah
											pengaturan player video Google Drive. Hubungi
											owner/admin.
										</p>
									)}
								</CardContent>
							</Card>
							</div>
						</TabsContent>

						<TabsContent value="contact">
							<div className="space-y-4">
							<DashboardHintCard
								title="Panduan: Kontak & sosial"
								variant="blue"
								storageKey="settings-tab-contact"
								description="Email kontak, alamat teks, lokasi Maps, dan URL sosial disimpan di pengaturan. Email harus format valid; sosial harus URL penuh agar ikon/footer berfungsi.">
								<ul className="list-disc list-inside space-y-1.5 text-sm">
									<li>
										<strong>Langkah</strong>: isi email → alamat multi-baris jika perlu → Lokasi Maps (teks alamat atau link <code className="text-xs bg-muted px-1 rounded">https://maps.app.goo.gl/...</code>) → isi Facebook/TikTok/Instagram/YouTube → simpan.
									</li>
									<li>
										<strong>Contoh valid</strong>: <code className="text-xs bg-muted px-1 rounded">kontak@kampus.ac.id</code>; Maps share link publik; <code className="text-xs bg-muted px-1 rounded">https://instagram.com/akun_resmi</code>.
									</li>
									<li>
										<strong>Contoh tidak valid</strong>: email tanpa <code className="text-xs bg-muted px-1 rounded">@</code>; URL sosial tanpa skema (tambahkan <code className="text-xs bg-muted px-1 rounded">https://</code>); link Maps expired/private.
									</li>
									<li>
										<strong>Jika gagal</strong>: periksa validasi field; paste ulang URL; simpan lagi.
									</li>
									<li>
										<strong>Izin</strong>: <code className="text-xs bg-muted px-1 rounded">settings.edit</code> untuk mengubah kontak.
									</li>
								</ul>
							</DashboardHintCard>
							<Card>
								<CardHeader>
									<CardTitle>Contact Information</CardTitle>
									<CardDescription>How visitors can reach you</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									<div className="space-y-2">
										<Label htmlFor="contactEmail">Contact Email</Label>
										<Input
											id="contactEmail"
											name="contactEmail"
											type="email"
											value={formData.contactEmail}
											onChange={handleInputChange}
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="address">Alamat</Label>
										<Textarea
											id="address"
											name="address"
											value={formData.address}
											onChange={handleInputChange}
											rows={3}
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="mapsLocationInput">Lokasi Maps</Label>
										<Input
											id="mapsLocationInput"
											name="mapsLocationInput"
											value={formData.mapsLocationInput || ''}
											onChange={handleInputChange}
											placeholder="Contoh: Jl. Gajayana No.50, Malang  atau  https://maps.app.goo.gl/..."
											disabled={!canEditSettings}
										/>
										<p className="text-xs text-muted-foreground">
											Isi dengan alamat teks atau link share Google Maps
											(termasuk maps.app.goo.gl). Kosongkan untuk pakai alamat
											default.
										</p>
									</div>

									<h3 className="text-lg font-medium mt-6 mb-3">
										Social Media Links
									</h3>
									<div className="space-y-4">
										<div className="space-y-2">
											<Label htmlFor="facebook">Facebook</Label>
											<Input
												id="facebook"
												name="socialLinks.facebook"
												value={formData.socialLinks?.facebook || ''}
												onChange={handleInputChange}
												placeholder="https://facebook.com/yourpage"
												disabled={!canEditSettings}
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="tiktok">TikTok</Label>
											<Input
												id="tiktok"
												name="socialLinks.tiktok"
												value={formData.socialLinks?.tiktok || ''}
												onChange={handleInputChange}
												placeholder="https://www.tiktok.com/@yourhandle"
												disabled={!canEditSettings}
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="instagram">Instagram</Label>
											<Input
												id="instagram"
												name="socialLinks.instagram"
												value={formData.socialLinks?.instagram || ''}
												onChange={handleInputChange}
												placeholder="https://instagram.com/yourprofile"
												disabled={!canEditSettings}
											/>
										</div>
										<div className="space-y-2">
											<Label htmlFor="youtube">YouTube</Label>
											<Input
												id="youtube"
												name="socialLinks.youtube"
												value={formData.socialLinks?.youtube || ''}
												onChange={handleInputChange}
												placeholder="https://youtube.com/yourchannel"
												disabled={!canEditSettings}
											/>
										</div>
									</div>
								</CardContent>
							</Card>
							</div>
						</TabsContent>

						<TabsContent value="links">
							<div className="space-y-4">
							<DashboardHintCard
								title="Panduan: Tautan cepat"
								variant="blue"
								storageKey="settings-tab-links"
								description="Quick links menampilkan label dan URL di footer. Setiap baris biasanya punya teks tampil dan href absolut. Jangan menyimpan secret atau token di URL.">
								<ul className="list-disc list-inside space-y-1.5 text-sm">
									<li>
										<strong>Langkah</strong>: tambah atau edit baris → isi label (mis. &quot;Perpustakaan&quot;) → tempel URL lengkap → urutkan jika UI mendukung → simpan pengaturan.
									</li>
									<li>
										<strong>Contoh valid</strong>: label <code className="text-xs bg-muted px-1 rounded">Fakultas</code>, URL <code className="text-xs bg-muted px-1 rounded">https://fst.uin-malang.ac.id</code>.
									</li>
									<li>
										<strong>Contoh tidak valid</strong>: URL relatif tanpa domain jika server mengharapkan absolut; link login dengan user/pass di query; HTTP jika situs target memaksa HTTPS mixed content.
									</li>
									<li>
										<strong>Jika gagal</strong>: buka URL di tab baru sebelum menyimpan; perbaiki typo; pastikan tidak ada spasi di awal/akhir.
									</li>
									<li>
										<strong>Izin</strong>: <code className="text-xs bg-muted px-1 rounded">settings.edit</code>.
									</li>
								</ul>
							</DashboardHintCard>
							<Card>
								<CardHeader>
									<CardTitle>Quick Links</CardTitle>
									<CardDescription>
										Kelola tautan penting yang ditampilkan di footer. Anda bisa mengubah label dan URL.
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									{(formData.quickLinks ?? []).map((link, idx) => (
										<div key={idx} className="flex items-end gap-2">
											<div className="flex-1 space-y-1">
												<Label>Label</Label>
												<Input
													value={link.label}
													onChange={(e) => {
														const updated = [...(formData.quickLinks ?? [])];
														updated[idx] = { ...updated[idx], label: e.target.value };
														setFormData({ ...formData, quickLinks: updated });
													}}
													placeholder="Nama tautan"
													disabled={!canEditSettings}
												/>
											</div>
											<div className="flex-1 space-y-1">
												<Label>URL</Label>
												<Input
													value={link.url}
													onChange={(e) => {
														const updated = [...(formData.quickLinks ?? [])];
														updated[idx] = { ...updated[idx], url: e.target.value };
														setFormData({ ...formData, quickLinks: updated });
													}}
													placeholder="https://..."
													disabled={!canEditSettings}
												/>
											</div>
											<Button aria-label="Tutup"
												type="button"
												variant="ghost"
												size="icon"
												className="shrink-0 text-destructive hover:text-destructive"
												disabled={!canEditSettings}
												onClick={() => {
													const updated = (formData.quickLinks ?? []).filter((_, i) => i !== idx);
													setFormData({ ...formData, quickLinks: updated });
												}}
											>
												<X className="h-4 w-4" />
											</Button>
										</div>
									))}
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={!canEditSettings}
										onClick={() => {
											setFormData({
												...formData,
												quickLinks: [...(formData.quickLinks ?? []), { label: '', url: '' }],
											});
										}}
									>
										<Plus className="h-4 w-4 mr-1" /> Tambah Link
									</Button>
								</CardContent>
							</Card>
							</div>
						</TabsContent>

						<TabsContent value="security">
							<div className="grid gap-6">
								<DashboardHintCard
									title="Panduan: Keamanan akun"
									variant="amber"
									storageKey="settings-tab-security"
									description="Password, sesi, dan (pada situs utama) pengaturan sistem seperti registrasi publik atau backup DB memengaruhi seluruh pengguna. Tindakan berisiko tetap di luar hint ini agar selalu terlihat.">
									<ul className="list-disc list-inside space-y-1.5 text-sm">
										<li>
											<strong>Langkah ubah password</strong>: isi password lama → password baru → konfirmasi → simpan → login ulang di perangkat lain jika perlu.
										</li>
										<li>
											<strong>Contoh valid</strong>: password baru minimal sesuai kebijakan server (biasanya panjang + huruf/angka); tidak sama dengan password lama.
										</li>
										<li>
											<strong>Contoh tidak valid</strong>: password tidak cocok; password lemah jika UI menolak; revoke sesi tanpa konfirmasi—batalkan jika tidak yakin.
										</li>
										<li>
											<strong>Revoke semua sesi</strong>: semua perangkat keluar; gunakan saat kehilangan perangkat. Backup/restore: ikuti OTP dan teks konfirmasi; salah restore bisa menimpa data.
										</li>
										<li>
											<strong>Izin</strong>: area owner/backup hanya untuk akun dengan peran sistem tertinggi.
										</li>
									</ul>
								</DashboardHintCard>

								{/* ── Domain Embed ── */}
								<Card>
									<CardHeader>
										<CardTitle className="flex items-center gap-2">
											<Globe className="h-5 w-5" />
											Domain Embed
										</CardTitle>
										<CardDescription>
											Kelola domain yang diizinkan untuk embed iframe di berita, event, dan galeri. Tiap
											subdomain dihitung terpisah oleh keamanan browser (mis.{' '}
											<code className="text-xs bg-muted px-1 rounded">uin-malang.ac.id</code> berbeda
											dari{' '}
											<code className="text-xs bg-muted px-1 rounded">informatika.uin-malang.ac.id</code>
											)—tambahkan semua yang dipakai link PDF/embed.
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-3">
										<p className="text-sm text-muted-foreground">
											<strong>{effectiveEmbedHostnames.length}</strong> hostname diizinkan untuk
											iframe/CSP (domain bawaan +{' '}
											{(formData.embedAllowedHosts ?? []).filter(Boolean).length} tambahan). Buka
											dialog untuk melihat daftar lengkap.
										</p>
										<p className="text-xs text-muted-foreground">
											Domain baru di konten dianalisis otomatis (keamanan + AI) satu kali: lolos → masuk daftar tambahan;
											{embedBlockedCount > 0 ? <strong className="text-red-600"> {embedBlockedCount} domain diblokir menunggu tinjauan.</strong> : ' belum ada yang diblokir.'}
										</p>
										<Button
											variant="outline"
											onClick={() => setEmbedDialogOpen(true)}>
											<Globe className="h-4 w-4 mr-2" />
											Kelola domain embed
										</Button>
									</CardContent>
								</Card>

								{/* ── Dialog Domain Embed ── */}
								<Dialog open={embedDialogOpen} onOpenChange={setEmbedDialogOpen}>
									<DialogContent className="w-[calc(100vw-2rem)] max-w-lg max-h-[85vh] overflow-y-auto">
										<DialogHeader>
											<DialogTitle>Domain Embed yang Diizinkan</DialogTitle>
											<DialogDescription className="text-left text-sm">
												Klik <strong>Tutup &amp; simpan</strong> untuk menyimpan ke server (sama
												dengan <strong>Simpan perubahan</strong> di bawah). Anda juga bisa memakai{' '}
												<strong>Simpan perubahan</strong> tanpa menutup dialog dulu.
											</DialogDescription>
										</DialogHeader>

										<div className="space-y-5">
											{/* Daftar bawaan (read-only) */}
											<div>
												<h4 className="text-sm font-semibold mb-1.5">Domain bawaan</h4>
												<p className="text-xs text-muted-foreground mb-2">
													Domain ini selalu diizinkan dan tidak bisa dihapus dari sini.
												</p>
												<div className="flex flex-wrap gap-1.5">
													{[...DEFAULT_EMBED_HOSTNAMES].sort().map((h) => (
														<span
															key={h}
															className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
															{h}
														</span>
													))}
												</div>
											</div>

											<EmbedDomainReview canEdit={!!canEditSettings} />

											{/* Daftar tambahan (editable) */}
											<div>
												<h4 className="text-sm font-semibold mb-1.5">Domain tambahan</h4>
												<p className="text-xs text-muted-foreground mb-2">
													Hostname (tanpa <code className="bg-muted px-1 rounded">https://</code>) yang ditambahkan akan diizinkan untuk iframe embed dan CSP.
												</p>
												<div className="space-y-2">
													{(formData.embedAllowedHosts ?? []).map((host, idx) => (
														<div key={idx} className="flex items-center gap-2">
															<Input
																value={host}
																onChange={(e) => {
																	const next = [...(formData.embedAllowedHosts ?? [])];
																	next[idx] = e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
																	setFormData((p) => ({ ...p, embedAllowedHosts: next }));
																}}
																placeholder="contoh: canva.com"
																disabled={!canEditSettings}
																className="flex-1 h-8 text-sm"
															/>
															{embedAuto.get(host)?.decidedBy === 'auto' ? (
																<span title={embedAuto.get(host)?.reason} className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
																	otomatis · Enco
																</span>
															) : null}
															<Button aria-label="Tutup"
																type="button"
																variant="ghost"
																size="icon"
																className="h-8 w-8 shrink-0"
																disabled={!canEditSettings}
																onClick={() => {
																	const next = (formData.embedAllowedHosts ?? []).filter((_, i) => i !== idx);
																	setFormData((p) => ({ ...p, embedAllowedHosts: next }));
																}}>
																<X className="h-4 w-4" />
															</Button>
														</div>
													))}
													<Button
														type="button"
														variant="outline"
														size="sm"
														disabled={!canEditSettings}
														onClick={() => {
															setFormData((p) => ({ ...p, embedAllowedHosts: [...(p.embedAllowedHosts ?? []), ''] }));
														}}>
														<Plus className="h-4 w-4 mr-1" />
														Tambah domain
													</Button>
												</div>
											</div>

											<div>
												<h4 className="text-sm font-semibold mb-1.5">
													Domain efektif (bawaan + tambahan)
												</h4>
												<p className="text-xs text-muted-foreground mb-2">
													Total <strong>{effectiveEmbedHostnames.length}</strong> hostname yang dipakai
													CSP untuk iframe setelah disimpan. Domain tambahan Anda ditandai dengan
													teks lebih gelap.
												</p>
												<div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-md border border-border/60 bg-muted/30 p-2">
													{effectiveEmbedHostnames.map((h) => {
														const isExtra = !(DEFAULT_EMBED_HOSTNAMES as readonly string[]).includes(
															h,
														);
														return (
															<span
																key={h}
																className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
																	isExtra
																		? 'bg-primary/15 text-foreground border border-primary/30'
																		: 'bg-muted text-muted-foreground'
																}`}>
																{h}
															</span>
														);
													})}
												</div>
											</div>
										</div>

										<DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												disabled={!canEditSettings || (formData.embedAllowedHosts ?? []).length === 0}
												onClick={() => setEmbedHostsResetConfirmOpen(true)}>
												<RotateCcw className="h-4 w-4 mr-1" />
												Reset ke default
											</Button>
											<Button
												variant="secondary"
												size="sm"
												disabled={updateSettingsMutation.isPending}
												onClick={() => void closeEmbedDialogAndSave()}>
												{updateSettingsMutation.isPending ? (
													<>
														<Loader2 className="h-4 w-4 mr-2 animate-spin" />
														Menyimpan...
													</>
												) : (
													'Tutup & simpan'
												)}
											</Button>
										</DialogFooter>
									</DialogContent>
								</Dialog>

								{!isTenant && (
									<Card>
										<CardHeader>
											<CardTitle>System Settings</CardTitle>
											<CardDescription>
												Configure system-wide settings
											</CardDescription>
										</CardHeader>
										<CardContent className="space-y-4">
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0">
													<Label htmlFor="enableRegistration">
														Enable Registration
													</Label>
													<p className="text-sm text-muted-foreground">
														Allow new users to register
													</p>
												</div>
												<Switch
													className="flex-shrink-0"
													id="enableRegistration"
													checked={formData.enableRegistration || false}
													onCheckedChange={(checked) =>
														handleSwitchChange('enableRegistration', checked)
													}
													disabled={!canEditSettings}
												/>
											</div>
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0">
													<Label htmlFor="maintenanceMode">
														Maintenance Mode
													</Label>
													<p className="text-sm text-muted-foreground">
														Visitors see the maintenance page with the Enco run game. Staff who are signed in can still open the site.
													</p>
												</div>
												<Switch
													className="flex-shrink-0"
													id="maintenanceMode"
													checked={formData.maintenanceMode}
													onCheckedChange={(checked) =>
														handleSwitchChange('maintenanceMode', checked)
													}
													disabled={!canEditSettings}
												/>
											</div>
										</CardContent>
									</Card>
								)}

								{(user?.role === 'owner' || user?.role === 'admin') && (
									<Card>
										<CardHeader>
											<CardTitle>Advanced</CardTitle>
											<CardDescription>
												Advanced system operations
											</CardDescription>
										</CardHeader>
										<CardContent>
											<div className="space-y-2">
												<p className="text-sm text-muted-foreground">
													Reset all settings to their default values. This
													action cannot be undone.
												</p>
												<Button
													variant="destructive"
													onClick={() => setResetAllSettingsConfirmOpen(true)}
													disabled={isResetting || !canEditSettings}>
													{isResetting ? (
														<>
															<Loader2 className="mr-2 h-4 w-4 animate-spin" />
															Resetting...
														</>
													) : (
														'Reset to Default'
													)}
												</Button>
											</div>
										</CardContent>
									</Card>
								)}

								{user?.role === 'owner' && (
									<Card className="border-blue-200/50 bg-blue-50/30 dark:border-blue-900/50 dark:bg-blue-950/20">
										<CardHeader>
											<CardTitle className="flex items-center gap-2">
												<Database className="h-5 w-5" />
												Backup Sekarang
											</CardTitle>
											<CardDescription>
												{isTenant
													? 'Buat snapshot backup komunitas ini untuk bulan berjalan. Jika sudah ada, snapshot lama akan di-override.'
													: 'Buat snapshot backup main website untuk bulan berjalan. Jika sudah ada, snapshot lama akan di-override.'}
											</CardDescription>
										</CardHeader>
										<CardContent>
											<Button
												onClick={() => {
													setShowBackupDialog(true);
												}}
												disabled={backupNowMut.isPending}>
												{backupNowMut.isPending ? (
													<>
														<Loader2 className="mr-2 h-4 w-4 animate-spin" />
														Sedang membackup...
													</>
												) : (
													<>
														<Save className="mr-2 h-4 w-4" />
														{isTenant ? 'Backup Komunitas Ini' : 'Backup Main Website'}
													</>
												)}
											</Button>
										</CardContent>
									</Card>
								)}

								{user?.role === 'owner' && (
									<Card className="border-amber-200/50 bg-amber-50/30 dark:border-amber-900/50 dark:bg-amber-950/20">
										<CardHeader>
											<CardTitle className="flex items-center gap-2">
												<Database className="h-5 w-5" />
												{isTenant ? 'Restore Komunitas dari Backup' : 'Reset all to Backup'}
											</CardTitle>
											<CardDescription>
												{isTenant
													? 'Mengembalikan database komunitas ini dari snapshot backup bulanan komunitas (bukan website utama). Memerlukan konfirmasi dan OTP ke email.'
													: 'Overwrite database utama dengan snapshot backup bulanan. Memerlukan konfirmasi dan OTP ke email.'}
											</CardDescription>
										</CardHeader>
										<CardContent className="space-y-4">
											<div>
												<Label>
													{isTenant
														? 'Pilih snapshot backup komunitas (bulan)'
														: 'Pilih backup bulan'}
												</Label>
												<Select
													value={restoreSnapshotKey}
													onValueChange={setRestoreSnapshotKey}>
													<SelectTrigger className="mt-2">
														<SelectValue placeholder={isTenant ? 'Pilih snapshot komunitas...' : 'Pilih snapshot...'} />
													</SelectTrigger>
													<SelectContent>
														{backupsList.map((b) => (
															<SelectItem
																key={b.key}
																value={b.key}>
																{b.label}
															</SelectItem>
														))}
													</SelectContent>
												</Select>
											</div>
											<Button
												variant="destructive"
												onClick={() => {
													if (!restoreSnapshotKey) {
														toast({
															title: 'Pilih backup',
															description:
																'Pilih bulan snapshot terlebih dahulu.',
															variant: 'destructive',
														});
														return;
													}
													setShowRestoreDialog(true);
													setRestoreOtpStep('confirm');
													setRestoreOtpCode('');
													setRestoreChallengeId('');
												}}
												disabled={
													restoreRequestOtpMut.isPending ||
													restoreConfirmMut.isPending
												}>
												<RotateCcw className="mr-2 h-4 w-4" />
												{isTenant ? 'Restore Komunitas' : 'Reset all to Backup'}
											</Button>
										</CardContent>
									</Card>
								)}

								<Dialog
									open={showBackupDialog}
									onOpenChange={setShowBackupDialog}>
									<DialogContent>
										<DialogHeader>
											<DialogTitle>
												{isTenant ? 'Backup Komunitas Ini' : 'Backup Main Website'}
											</DialogTitle>
										</DialogHeader>
										<div className="space-y-4">
											<div className="rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/30">
												<p className="text-sm text-blue-800 dark:text-blue-200">
													Buat snapshot backup untuk bulan ini.
													Jika snapshot bulan ini sudah ada, data lama akan ditimpa
													dengan data terbaru.
												</p>
											</div>
										</div>
										<DialogFooter>
											<Button
												variant="outline"
												onClick={() => setShowBackupDialog(false)}
												disabled={backupNowMut.isPending}>
												Batal
											</Button>
											<Button
												onClick={() => {
													backupNowMut.mutate();
												}}
												disabled={backupNowMut.isPending}>
												{backupNowMut.isPending ? (
													<>
														<Loader2 className="mr-2 h-4 w-4 animate-spin" />
														Sedang membackup...
													</>
												) : (
													<>
														<Save className="mr-2 h-4 w-4" />
														Lanjutkan Backup
													</>
												)}
											</Button>
										</DialogFooter>
									</DialogContent>
								</Dialog>

								<Dialog
									open={showRestoreDialog}
									onOpenChange={setShowRestoreDialog}>
									<DialogContent>
										<DialogHeader>
											<DialogTitle>
												{isTenant
													? 'Restore Database Komunitas'
													: 'Reset Database ke Backup'}
											</DialogTitle>
										</DialogHeader>
										<div className="space-y-4">
											<div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
												<p className="text-sm text-amber-800 dark:text-amber-200">
													{isTenant
														? 'Semua data di database komunitas ini akan diganti dengan isi snapshot backup komunitas yang dipilih. Website utama tidak terpengaruh. Tindakan ini tidak dapat dibatalkan.'
														: 'Semua data di database utama akan diganti dengan isi backup. Ini tidak dapat dibatalkan.'}
												</p>
											</div>
											{restoreOtpStep === 'confirm' ? (
												<Button
													onClick={() => restoreRequestOtpMut.mutate()}
													disabled={restoreRequestOtpMut.isPending}>
													{restoreRequestOtpMut.isPending ? (
														<>
															<Loader2 className="mr-2 h-4 w-4 animate-spin" />
															Mengirim OTP...
														</>
													) : (
														'Kirim OTP ke Email'
													)}
												</Button>
											) : (
												<div className="space-y-2">
													<Label>Kode OTP</Label>
													<InputOTP
														maxLength={6}
														value={restoreOtpCode}
														onChange={setRestoreOtpCode}>
														<InputOTPGroup>
															<InputOTPSlot index={0} />
															<InputOTPSlot index={1} />
															<InputOTPSlot index={2} />
															<InputOTPSlot index={3} />
															<InputOTPSlot index={4} />
															<InputOTPSlot index={5} />
														</InputOTPGroup>
													</InputOTP>
													<Button
														variant="destructive"
														className="w-full"
														onClick={() => restoreConfirmMut.mutate()}
														disabled={
															restoreOtpCode.length !== 6 ||
															restoreConfirmMut.isPending
														}>
														{restoreConfirmMut.isPending ? (
															<>
																<Loader2 className="mr-2 h-4 w-4 animate-spin" />
																Memulihkan...
															</>
														) : (
															'Konfirmasi & Restore'
														)}
													</Button>
												</div>
											)}
										</div>
										<DialogFooter>
											<Button
												variant="outline"
												onClick={() => {
													setShowRestoreDialog(false);
													setRestoreOtpStep('confirm');
													setRestoreOtpCode('');
												}}>
												Batal
											</Button>
										</DialogFooter>
									</DialogContent>
								</Dialog>

								{canEditSettings && (
									<div className="flex justify-end">
										<Button
											onClick={saveSettings}
											disabled={
												updateSettingsMutation.isPending ||
												isLoading ||
												!formData
											}>
											{updateSettingsMutation.isPending ? (
												<>
													<Loader2 className="mr-2 h-4 w-4 animate-spin" />
													Saving...
												</>
											) : (
												<>
													<Save className="mr-2 h-4 w-4" />
													Simpan perubahan
												</>
											)}
										</Button>
									</div>
								)}
							</div>
						</TabsContent>

						<TabsContent value="home-images">
							<Suspense fallback={tabFallback}><HomeImagesTab canEdit={canEditSettings} isTenant={isTenant} /></Suspense>
						</TabsContent>

						<TabsContent value="home-config">
							<Suspense fallback={tabFallback}><HomeConfigTab canEdit={canEditHomeConfig} isTenant={isTenant} /></Suspense>
						</TabsContent>

						{(canViewHomeConfig || canEditHomeConfig) && (
							<TabsContent value="tampilan">
								<Suspense fallback={tabFallback}>
									<div className="space-y-4">
										<VersionEditor />
										<HeroDisplayEditor />
										<MascotEditor />
										<DecorEditor />
										<MaintenanceEditor />
									</div>
								</Suspense>
							</TabsContent>
						)}

						{canViewSocialFeed && (
							<TabsContent value="social-feed">
								<SocialFeedSettingsPanel />
							</TabsContent>
						)}

						<TabsContent value="middleware">
							{middlewareSettings ? (
								<div className="space-y-6">
									<DashboardHintCard
										title="Panduan: Middleware keamanan"
										variant="rose"
										storageKey="settings-tab-middleware"
										description="Hanya owner situs utama. Opsi di sini mengatur perlindungan API, rate limit, dan perilaku server-side. Salah setel bisa memblokir pengguna sah atau sebaliknya membuka penyalahgunaan.">
										<ul className="list-disc list-inside space-y-1.5 text-sm">
											<li>
												<strong>Langkah aman</strong>: catat nilai lama → ubah satu opsi → simpan → uji endpoint publik (login, halaman utama) → jika bermasalah, kembalikan nilai.
											</li>
											<li>
												<strong>Contoh valid</strong>: rate limit moderat untuk API publik; protection ON di produksi; menonaktifkan sementara hanya saat debug dengan jendela waktu jelas.
											</li>
											<li>
												<strong>Contoh tidak valid / berisiko</strong>: mematikan semua proteksi permanen; rate limit 0 atau sangat rendah sehingga pengguna kena throttle massal.
											</li>
											<li>
												<strong>Jika situs error 429/403 massal</strong>: longgarkan limit sedikit atau kecualikan IP internal sesuai kebijakan; jangan hapus proteksi tanpa analisis.
											</li>
											<li>
												<strong>Izin</strong>: hanya owner; pengguna biasa tidak melihat tab ini.
											</li>
										</ul>
									</DashboardHintCard>
									<Card>
										<CardHeader>
											<CardTitle className="flex items-center gap-2">
												<Shield className="h-5 w-5" />
												Middleware Security Settings
											</CardTitle>
											<CardDescription>
												Configure server-side security middleware. Only system
												owners can modify these settings.
											</CardDescription>
										</CardHeader>
										<CardContent className="space-y-6">
											{/* Master Toggle for All Middleware */}
											<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between border rounded-lg bg-blue-50 dark:bg-blue-950/20">
												<div className="min-w-0 space-y-0.5">
													<div className="flex items-center gap-2">
														<Settings className="h-4 w-4 flex-shrink-0 text-blue-600" />
														<label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
															Enable All Security Middleware
														</label>
													</div>
													<p className="text-xs text-muted-foreground">
														Master toggle to enable or disable all security
														protections at once
													</p>
												</div>
												<Switch aria-label="Enable All Security Middleware"
													className="flex-shrink-0"
													checked={middlewareFormData.allEnabled}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange('allEnabled', checked)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* API Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">API Protection</Label>
													<p className="text-sm text-muted-foreground">
														Protects API endpoints from unauthorized access and
														direct browser calls
													</p>
												</div>
												<Switch aria-label="API Protection"
													className="flex-shrink-0"
													checked={middlewareFormData.apiProtectionEnabled}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'apiProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* API Rate Limiting */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">API Rate Limiting</Label>
													<p className="text-sm text-muted-foreground">
														Limits API requests per IP address (100
														requests/minute)
													</p>
												</div>
												<Switch aria-label="API Rate Limiting"
													className="flex-shrink-0"
													checked={middlewareFormData.apiRateLimitEnabled}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'apiRateLimitEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* DDoS Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">DDoS Protection</Label>
													<p className="text-sm text-muted-foreground">
														Multi-tier DDoS protection system with automatic
														blocking
													</p>
												</div>
												<Switch aria-label="DDoS Protection"
													className="flex-shrink-0"
													checked={middlewareFormData.ddosProtectionEnabled}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'ddosProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* SQL Injection Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">
														SQL Injection Protection
													</Label>
													<p className="text-sm text-muted-foreground">
														Detects and blocks SQL injection attempts in
														requests
													</p>
												</div>
												<Switch aria-label="SQL Injection Protection"
													className="flex-shrink-0"
													checked={
														middlewareFormData.sqlInjectionProtectionEnabled
													}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'sqlInjectionProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* NoSQL Injection Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">
														NoSQL Injection Protection
													</Label>
													<p className="text-sm text-muted-foreground">
														Detects and blocks injeksi query attempts in
														PostgreSQL queries
													</p>
												</div>
												<Switch aria-label="NoSQL Injection Protection"
													className="flex-shrink-0"
													checked={
														middlewareFormData.noSqlInjectionProtectionEnabled
													}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'noSqlInjectionProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* Anti-Spoofing Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">
														Anti-Spoofing Protection
													</Label>
													<p className="text-sm text-muted-foreground">
														Detects and blocks IP spoofing, user-agent spoofing,
														and referrer spoofing attempts
													</p>
												</div>
												<Switch aria-label="Anti-Spoofing Protection"
													className="flex-shrink-0"
													checked={
														middlewareFormData.antiSpoofingProtectionEnabled
													}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'antiSpoofingProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* DNS Layer Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">
														DNS Layer Protection
													</Label>
													<p className="text-sm text-muted-foreground">
														Protects against DNS rebinding, cache poisoning, and
														suspicious domain attacks
													</p>
												</div>
												<Switch aria-label="DNS Layer Protection"
													className="flex-shrink-0"
													checked={middlewareFormData.dnsLayerProtectionEnabled}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'dnsLayerProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* Port Scanning Protection */}
											<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
												<div className="min-w-0 space-y-0.5">
													<Label className="text-base">
														Port Scanning Protection
													</Label>
													<p className="text-sm text-muted-foreground">
														Detects and blocks port scanning attempts and
														suspicious request patterns
													</p>
												</div>
												<Switch aria-label="Port Scanning Protection"
													className="flex-shrink-0"
													checked={
														middlewareFormData.portScanningProtectionEnabled
													}
													onCheckedChange={(checked) =>
														handleMiddlewareSwitchChange(
															'portScanningProtectionEnabled',
															checked,
														)
													}
													disabled={updateMiddlewareSettingsMutation.isPending}
												/>
											</div>

											{/* Last Updated Info */}
											{middlewareFormData.updatedAt && (
												<div className="pt-4 border-t">
													<p className="text-sm text-muted-foreground">
														Last updated:{' '}
														{new Date(
															middlewareFormData.updatedAt,
														).toLocaleString()}
														{middlewareFormData.updatedBy &&
															` by ${middlewareFormData.updatedBy}`}
													</p>
												</div>
											)}
										</CardContent>
									</Card>
								</div>
							) : (
								<div className="flex justify-center items-center h-64">
									<Loader2 className="h-8 w-8 animate-spin text-primary" />
								</div>
							)}
						</TabsContent>

						<TabsContent value="profile">
							<div className="space-y-6">
								<UserProfileEditor
									user={user}
									onUpdate={() => {
										// Refresh user data
										queryClient.invalidateQueries({
											queryKey: ['/api/auth/me'],
										});
									}}
								/>

								<IntegrationCard as="staff" />

								<TenantOwnerDeleteAccountSection />

								{/* Change Password Section */}
								<Card>
									<CardHeader>
										<CardTitle>Change Password</CardTitle>
										<CardDescription>
											Ganti password akun Anda
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-4">
										<div className="space-y-2">
											<Label htmlFor="newPassword">New Password</Label>
											<div className="relative">
												<Input
													id="newPassword"
													name="newPassword"
													type={showNew ? 'text' : 'password'}
													value={passwordData.newPassword}
													onChange={handlePasswordChange}
												/>
												<button
													type="button"
													className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground"
													onClick={() => setShowNew((v) => !v)}
													aria-label={
														showNew ? 'Hide password' : 'Show password'
													}>
													{showNew ? (
														<EyeOff className="h-4 w-4" />
													) : (
														<Eye className="h-4 w-4" />
													)}
												</button>
											</div>
										</div>
										<div className="space-y-2">
											<Label htmlFor="confirmPassword">
												Confirm New Password
											</Label>
											<div className="relative">
												<Input
													id="confirmPassword"
													name="confirmPassword"
													type={showConfirm ? 'text' : 'password'}
													value={passwordData.confirmPassword}
													onChange={handlePasswordChange}
												/>
												<button
													type="button"
													className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground"
													onClick={() => setShowConfirm((v) => !v)}
													aria-label={
														showConfirm ? 'Hide password' : 'Show password'
													}>
													{showConfirm ? (
														<EyeOff className="h-4 w-4" />
													) : (
														<Eye className="h-4 w-4" />
													)}
												</button>
											</div>
										</div>
										{pwOtpStep === 'otp' && (
											<div className="space-y-2">
												<Label>Kode OTP (cek email)</Label>
												<div className="flex justify-center">
													<InputOTP
														maxLength={6}
														value={pwOtpCode}
														onChange={(value) => setPwOtpCode(value)}>
														<InputOTPGroup>
															<InputOTPSlot index={0} />
															<InputOTPSlot index={1} />
															<InputOTPSlot index={2} />
															<InputOTPSlot index={3} />
															<InputOTPSlot index={4} />
															<InputOTPSlot index={5} />
														</InputOTPGroup>
													</InputOTP>
												</div>
												<p className="text-xs text-muted-foreground text-center">
													Kode berlaku 10 menit
												</p>
											</div>
										)}
										<div className="flex gap-2 mt-2">
											{pwOtpStep === 'otp' && (
												<Button
													variant="outline"
													onClick={() => {
														setPwOtpStep('form');
														setPwOtpCode('');
														setPwChallengeId('');
													}}>
													Batal
												</Button>
											)}
											<Button
												onClick={changePassword}
												disabled={
													changePasswordMutation.isPending || pwOtpLoading
												}>
												{changePasswordMutation.isPending || pwOtpLoading ? (
													<>
														<Loader2 className="mr-2 h-4 w-4 animate-spin" />
														{pwOtpStep === 'form'
															? 'Mengirim OTP...'
															: 'Mengubah...'}
													</>
												) : pwOtpStep === 'form' ? (
													'Kirim OTP & Ubah Password'
												) : (
													'Konfirmasi & Ubah Password'
												)}
											</Button>
										</div>
									</CardContent>
								</Card>

								{/* Security Section */}
								<Card>
									<CardHeader>
										<CardTitle className="flex items-center gap-2">
											<Shield className="h-5 w-5" />
											Security
										</CardTitle>
										<CardDescription>
											Manage your account security settings
										</CardDescription>
									</CardHeader>
									<CardContent className="space-y-4">
										{/* Active Sessions */}
										<div>
											<h4 className="font-medium mb-2">Active Sessions</h4>
											<SessionsList />
										</div>
										<div className="rounded-lg border border-red-200 bg-red-50 p-4">
											<div className="flex items-start gap-3">
												<LogOut className="h-5 w-5 text-red-600 mt-0.5" />
												<div className="flex-1">
													<h4 className="font-medium text-red-800">
														Revoke All Sessions
													</h4>
													<p className="text-sm text-red-700 mt-1">
														Log out from all devices and browsers. This will
														immediately end all active sessions for your
														account.
													</p>
													<Button
														variant="destructive"
														size="sm"
														className="mt-3"
														onClick={() => setShowRevokeDialog(true)}
														disabled={revokeSessionsMutation.isPending}>
														{revokeSessionsMutation.isPending ? (
															<>
																<Loader2 className="mr-2 h-4 w-4 animate-spin" />
																Revoking...
															</>
														) : (
															<>
																<LogOut className="mr-2 h-4 w-4" />
																Revoke All Sessions
															</>
														)}
													</Button>
												</div>
											</div>
										</div>
									</CardContent>
								</Card>

								{/* Custom Confirm Dialog */}
								{showRevokeDialog && (
									<div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
										<div className="w-full max-w-md rounded-lg bg-background border border-border p-6 shadow-lg">
											<h3 className="text-lg font-semibold">
												Revoke All Sessions
											</h3>
											<p className="mt-2 text-sm text-muted-foreground">
												Apakah Anda yakin ingin logout dari semua perangkat dan
												browser? Ini akan mengakhiri semua sesi aktif.
											</p>
											<div className="mt-4 flex justify-end gap-2">
												<Button
													variant="outline"
													onClick={() => setShowRevokeDialog(false)}>
													Batal
												</Button>
												<Button
													variant="destructive"
													onClick={() => {
														setShowRevokeDialog(false);
														revokeSessionsMutation.mutate();
													}}>
													Ya, Revoke Semua
												</Button>
											</div>
										</div>
									</div>
								)}
							</div>
						</TabsContent>
					</>
				)}
			</Tabs>

			{(activeTab !== 'security' &&
				activeTab !== 'profile' &&
				activeTab !== 'middleware' &&
				activeTab !== 'home-images' &&
				activeTab !== 'home-config' &&
				activeTab !== 'tampilan' &&
				activeTab !== 'appearance' &&
				canEditSettings) ||
			(activeTab === 'appearance' &&
				(canEditSettings || canManageAnimations)) ||
			(activeTab === 'middleware' &&
				!isTenant &&
				user &&
				user.role === 'owner') ? (
				<div className="mt-6 flex justify-end">
					<Button
						onClick={
							activeTab === 'middleware' ? saveMiddlewareSettings : saveSettings
						}
						disabled={
							activeTab === 'middleware'
								? updateMiddlewareSettingsMutation.isPending ||
									isMiddlewareLoading
								: updateSettingsMutation.isPending || isLoading || !formData
						}>
						{(
							activeTab === 'middleware'
								? updateMiddlewareSettingsMutation.isPending
								: updateSettingsMutation.isPending
						) ? (
							<>
								<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								Saving...
							</>
						) : (
							<>
								<Save className="mr-2 h-4 w-4" />
								Simpan perubahan
							</>
						)}
					</Button>
				</div>
			) : null}

			<ConfirmDeleteAlertDialog
				open={embedHostsResetConfirmOpen}
				onOpenChange={setEmbedHostsResetConfirmOpen}
				title="Reset domain embed?"
				description="Reset domain tambahan ke kosong? Hanya domain bawaan yang akan diizinkan."
				confirmLabel="Reset"
				onConfirm={() => {
					setFormData((p) => ({ ...p, embedAllowedHosts: [] }));
				}}
			/>

			<ConfirmDeleteAlertDialog
				open={resetAllSettingsConfirmOpen}
				onOpenChange={setResetAllSettingsConfirmOpen}
				title="Reset semua pengaturan?"
				description="Semua pengaturan akan dikembalikan ke nilai default. Tindakan ini tidak dapat dibatalkan."
				confirmLabel="Reset"
				isPending={isResetting}
				onConfirm={async () => {
					await resetToDefault();
				}}
			/>
		</DashboardLayout>
	);
}

function SessionsList() {
	const { data, isLoading, refetch } = useQuery({
		queryKey: ['/api/auth/sessions'],
		refetchInterval: 30000,
	});

	function formatTimeAgo(dateInput: string | number | Date) {
		const date = new Date(dateInput);
		const diffMs = Date.now() - date.getTime();
		const minutes = Math.floor(diffMs / 60000);
		if (minutes < 60) return `${minutes}m ago`;
		const hours = Math.floor(minutes / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.floor(hours / 24);
		return `${days}d ago`;
	}

	const revokeOne = useMutation({
		mutationFn: async (sessionId: string) => {
			return await apiRequest('POST', '/api/auth/sessions/revoke', {
				sessionId,
			});
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['/api/auth/sessions'] });
		},
	});

	if (isLoading)
		return (
			<div className="text-sm text-muted-foreground">Memuat sesi...</div>
		);

	const sessions = (data as any[]) || [];
	if (!sessions.length) {
		return (
			<div className="text-sm text-muted-foreground">No active sessions</div>
		);
	}

	return (
		<div className="space-y-2">
			{sessions.map((s: any) => {
				const isRevoked = !!s.revokedAt;
				const created = new Date(s.createdAt);
				const lastActive = new Date(s.lastActive || s.createdAt);
				return (
					<div
						key={s.sessionId}
						className="flex flex-col gap-2 rounded border p-2 sm:flex-row sm:items-center sm:justify-between">
						<div className="min-w-0 flex items-center gap-2">
							<Laptop className="h-4 w-4 flex-shrink-0" />
							<div className="min-w-0 text-sm">
								<div className="font-medium">
									{s.device || 'Device'} • {s.os || 'OS'} •{' '}
									{s.browser || 'Browser'}
								</div>
								<div className="text-xs text-muted-foreground">
									IP {s.ip || '-'}
									{s.location ? ` • ${s.location}` : ''} • Login{' '}
									{created.toLocaleString()} • Last active{' '}
									{lastActive.toLocaleString()} • {formatTimeAgo(lastActive)}
								</div>
							</div>
						</div>
						<div className="flex flex-shrink-0 items-center gap-2">
							{isRevoked ? (
								<span className="text-xs text-red-600">revoked</span>
							) : (
								<Button
									variant="destructive"
									size="sm"
									onClick={() => revokeOne.mutate(s.sessionId)}
									disabled={revokeOne.isPending}>
									Revoke
								</Button>
							)}
						</div>
					</div>
				);
			})}
		</div>
	);
}
