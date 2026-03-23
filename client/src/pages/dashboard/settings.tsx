import DashboardLayout from '@/components/dashboard/dashboard-layout';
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
import { Switch } from '@/components/ui/switch';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
// import { usePermissionGuardAny } from '@/hooks/use-permission-guard'; // Tidak digunakan lagi
import { usePermissionRefresh } from '@/hooks/use-permission-refresh';
import { useToast } from '@/hooks/use-toast';
import { ActivityTemplates, logActivity } from '@/lib/activity-logger';
import { useAuth } from '@/lib/auth';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
	Calendar,
	CheckCircle2,
	Copy,
	Database,
	Eye,
	EyeOff,
	Image,
	Laptop,
	Loader2,
	LogOut,
	Plus,
	RotateCcw,
	Save,
	Settings,
	Shield,
	Trash2,
	Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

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
	const { toast } = useToast();
	const [activeTab, setActiveTab] = useState(
		canViewSettings ? 'general' : canViewHomeConfig ? 'home-config' : 'profile',
	);
	const [isResetting, setIsResetting] = useState(false);

	// Update activeTab when permissions change
	useEffect(() => {
		if (!canViewSettings && activeTab !== 'profile' && activeTab !== 'home-config') {
			setActiveTab(canViewHomeConfig ? 'home-config' : 'profile');
		}
	}, [canViewSettings, canViewHomeConfig, activeTab]);

	// Password change form
	const [passwordData, setPasswordData] = useState<PasswordChangeData>({
		newPassword: '',
			confirmPassword: '',
	});
	const [showNew, setShowNew] = useState(false);
	const [showConfirm, setShowConfirm] = useState(false);
	const [showRevokeDialog, setShowRevokeDialog] = useState(false);

	// Restore backup state (owner-only)
	const [showRestoreDialog, setShowRestoreDialog] = useState(false);
	const [restoreSnapshotKey, setRestoreSnapshotKey] = useState('');
	const [restoreOtpStep, setRestoreOtpStep] = useState<'confirm' | 'otp'>('confirm');
	const [restoreChallengeId, setRestoreChallengeId] = useState('');
	const [restoreOtpCode, setRestoreOtpCode] = useState('');

	// OTP flow state for change password
	const [pwOtpStep, setPwOtpStep] = useState<'form' | 'otp'>('form');
	const [pwChallengeId, setPwChallengeId] = useState('');
	const [pwOtpCode, setPwOtpCode] = useState('');
	const [pwOtpLoading, setPwOtpLoading] = useState(false);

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
		contactEmail: 'hmti@uin-malang.ac.id',
		address:
			'Gedung Fakultas Sains dan Teknologi UIN Malang, Jl. Gajayana No.50, Malang',
		mapsLocationInput: '',
		mapsEmbedUrl: '',
		enableRegistration: false,
		maintenanceMode: false,
		eventsAutoScrollEnabled: true,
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
			youtube: 'https://www.youtube.com/@himatifencoder',
		},
		links: {
			uinMalang: 'https://uin-malang.ac.id/',
			fakultasSainsTeknologi: 'https://saintek.uin-malang.ac.id/',
			jurusanTeknikInformatika: 'https://informatika.uin-malang.ac.id/',
			perpustakaan: 'https://library.uin-malang.ac.id/',
		},
	};

	// Fetch settings
	const {
		data: settings,
		isLoading,
		refetch: refetchSettings,
	} = useQuery({
		queryKey: ['/api/settings'],
		placeholderData: defaultSettings,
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
	const { data: backupsList = [] } = useQuery<{ key: string; label: string }[]>({
		queryKey: ['/api/backups/monthly'],
		enabled: user?.role === 'owner' && activeTab === 'security',
		staleTime: 60 * 1000,
	});

	const restoreRequestOtpMut = useMutation({
		mutationFn: async () => {
			const res = await apiRequest('POST', '/api/backups/restore/request-otp', {});
			return (await res.json()) as { challengeId: string };
		},
		onSuccess: (data) => {
			setRestoreChallengeId(data.challengeId);
			setRestoreOtpStep('otp');
			toast({ title: 'OTP dikirim ke email', description: 'Masukkan kode untuk konfirmasi.' });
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
			toast({ title: 'Berhasil', description: 'Database berhasil di-restore dari backup.' });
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

	const [formData, setFormData] = useState<SiteSettings>(defaultSettings);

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

			// Also invalidate the query to ensure data consistency
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			queryClient.invalidateQueries({ queryKey: ['/api/dashboard/stats'] });

			// Force refetch to ensure UI is updated
			refetchSettings();

			// Force refresh all settings queries across the app
			queryClient.refetchQueries({ queryKey: ['/api/settings'] });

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
			toast({ title: 'Error', description: 'New passwords do not match.', variant: 'destructive' });
			return;
		}
		if (passwordData.newPassword.length < 8) {
			toast({ title: 'Error', description: 'Password should be at least 8 characters long.', variant: 'destructive' });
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
				const retryInfo = data.retryAfterSeconds ? ` (tunggu ${data.retryAfterSeconds} detik)` : '';
				toast({ title: 'Error', description: (data.message || 'Gagal mengirim OTP') + retryInfo, variant: 'destructive' });
				return;
			}
			if (data.challengeId) setPwChallengeId(data.challengeId);
			setPwOtpStep('otp');
			toast({ title: 'OTP Dikirim', description: 'Cek email Anda untuk kode OTP.' });
		} catch {
			toast({ title: 'Error', description: 'Gagal mengirim OTP', variant: 'destructive' });
		} finally {
			setPwOtpLoading(false);
		}
	};

	// Confirm change password with OTP
	const changePasswordMutation = useMutation({
		mutationFn: async (data: PasswordChangeData & { challengeId: string; otpCode: string }) => {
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
				description: error.message || 'There was a problem changing your password.',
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
				(toggle) =>
					updatedData[toggle] === firstToggleValue,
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
				toast({ title: 'Error', description: 'Masukkan 6 digit kode OTP.', variant: 'destructive' });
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
			<DashboardLayout title="Settings">
				<div className="flex items-center justify-center h-64">
					<div className="flex items-center space-x-2">
						<Loader2 className="h-6 w-6 animate-spin" />
						<span>Loading permissions...</span>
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
		<DashboardLayout title="Settings">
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
					{user && user.role === 'owner' && (
						<TabsTrigger value="middleware">Middleware</TabsTrigger>
					)}
					<TabsTrigger value="profile">Profile</TabsTrigger>
				</TabsList>

				{(isLoading && activeTab !== 'middleware' && activeTab !== 'home-config') ||
				(!formData && activeTab !== 'middleware' && activeTab !== 'home-config') ||
				(isMiddlewareLoading &&
					activeTab === 'middleware' &&
					!middlewareSettings) ? (
					<div className="flex justify-center items-center h-64">
						<Loader2 className="h-8 w-8 animate-spin text-primary" />
					</div>
				) : (
					<>
						<TabsContent value="general">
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
						</TabsContent>

					<TabsContent value="appearance">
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
											Aktifkan animasi scroll otomatis (marquee) pada section event di halaman utama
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
								<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mt-4 pt-4 border-t">
									<div className="min-w-0">
										<Label htmlFor="feedbackSubmitEnabled">
											Feedback: Tombol Kirim
										</Label>
										<p className="text-sm text-muted-foreground">
											Tampilkan tombol &quot;Tulis Saran/Kritik&quot; di footer. Jika dimatikan, card feedback juga ikut tersembunyi.
										</p>
									</div>
									<Switch
										className="flex-shrink-0"
										id="feedbackSubmitEnabled"
										checked={formData.feedbackSubmitEnabled ?? true}
										onCheckedChange={(checked) =>
											handleSwitchChange('feedbackSubmitEnabled', checked)
										}
										disabled={!canManageAnimations}
									/>
								</div>
								<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mt-4 pt-4 border-t">
									<div className="min-w-0">
										<Label htmlFor="feedbackCardsEnabled">
											Feedback: Card di Footer
										</Label>
										<p className="text-sm text-muted-foreground">
											Tampilkan section card saran/kritik di footer. Hanya berlaku jika tombol kirim aktif.
										</p>
									</div>
									<Switch
										className="flex-shrink-0"
										id="feedbackCardsEnabled"
										checked={formData.feedbackCardsEnabled ?? true}
										onCheckedChange={(checked) =>
											handleSwitchChange('feedbackCardsEnabled', checked)
										}
										disabled={!canManageAnimations || !(formData.feedbackSubmitEnabled ?? true)}
									/>
								</div>
								<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mt-4 pt-4 border-t">
									<div className="min-w-0">
										<Label htmlFor="feedbackCardsAutoScrollEnabled">
											Feedback Cards: Auto-scroll
										</Label>
										<p className="text-sm text-muted-foreground">
											Aktifkan animasi scroll otomatis card saran/kritik di footer
										</p>
									</div>
									<Switch
										className="flex-shrink-0"
										id="feedbackCardsAutoScrollEnabled"
										checked={formData.feedbackCardsAutoScrollEnabled ?? true}
										onCheckedChange={(checked) =>
											handleSwitchChange('feedbackCardsAutoScrollEnabled', checked)
										}
										disabled={!canManageAnimations || !(formData.feedbackSubmitEnabled ?? true) || !(formData.feedbackCardsEnabled ?? true)}
									/>
								</div>
								<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mt-4 pt-4 border-t">
									<div className="min-w-0">
										<Label htmlFor="feedbackPublicTypeFilter">
											Feedback: Filter Tampilan Publik
										</Label>
										<p className="text-sm text-muted-foreground">
											Pilih jenis feedback yang ditampilkan di footer publik
										</p>
									</div>
									<Select
										value={formData.feedbackPublicTypeFilter ?? 'all'}
										onValueChange={(value) =>
											setFormData({ ...formData, feedbackPublicTypeFilter: value })
										}
										disabled={!canManageAnimations}
									>
										<SelectTrigger className="w-[160px] flex-shrink-0">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="all">Keduanya</SelectItem>
											<SelectItem value="saran">Saran saja</SelectItem>
											<SelectItem value="kritik">Kritik saja</SelectItem>
										</SelectContent>
									</Select>
								</div>
								{!canManageAnimations && (
									<p className="text-xs text-muted-foreground">
										Kamu tidak memiliki permission <strong>settings.animations</strong> untuk mengubah pengaturan animasi. Hubungi owner/admin.
									</p>
								)}
							</CardContent>
						</Card>
					</TabsContent>

						<TabsContent value="contact">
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
									<Label htmlFor="address">Address</Label>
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
										Isi dengan alamat teks atau link share Google Maps (termasuk maps.app.goo.gl). Kosongkan untuk pakai alamat default.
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
						</TabsContent>

						<TabsContent value="links">
							<Card>
								<CardHeader>
									<CardTitle>Quick Links</CardTitle>
									<CardDescription>
										Manage important links displayed in the footer
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									<div className="space-y-2">
										<Label htmlFor="uinMalang">UIN Malang</Label>
										<Input
											id="uinMalang"
											name="links.uinMalang"
											value={formData.links?.uinMalang || ''}
											onChange={handleInputChange}
											placeholder="https://uin-malang.ac.id/"
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="fakultasSainsTeknologi">
											Fakultas Sains dan Teknologi
										</Label>
										<Input
											id="fakultasSainsTeknologi"
											name="links.fakultasSainsTeknologi"
											value={formData.links?.fakultasSainsTeknologi || ''}
											onChange={handleInputChange}
											placeholder="https://saintek.uin-malang.ac.id/"
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="jurusanTeknikInformatika">
											Jurusan Teknik Informatika
										</Label>
										<Input
											id="jurusanTeknikInformatika"
											name="links.jurusanTeknikInformatika"
											value={formData.links?.jurusanTeknikInformatika || ''}
											onChange={handleInputChange}
											placeholder="https://informatika.uin-malang.ac.id/"
											disabled={!canEditSettings}
										/>
									</div>
									<div className="space-y-2">
										<Label htmlFor="perpustakaan">Perpustakaan</Label>
										<Input
											id="perpustakaan"
											name="links.perpustakaan"
											value={formData.links?.perpustakaan || ''}
											onChange={handleInputChange}
											placeholder="https://library.uin-malang.ac.id/"
											disabled={!canEditSettings}
										/>
									</div>
								</CardContent>
							</Card>
						</TabsContent>

						<TabsContent value="security">
							<div className="grid gap-6">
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
													Put the site in maintenance mode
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
													onClick={() => {
														if (
															window.confirm(
																'Are you sure you want to reset all settings to their default values? This action cannot be undone.',
															)
														) {
															resetToDefault();
														}
													}}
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
									<Card className="border-amber-200/50 bg-amber-50/30 dark:border-amber-900/50 dark:bg-amber-950/20">
										<CardHeader>
											<CardTitle className="flex items-center gap-2">
												<Database className="h-5 w-5" />
												Reset all to Backup
											</CardTitle>
											<CardDescription>
												Overwrite database utama dengan snapshot backup bulanan.
												Memerlukan konfirmasi dan OTP ke email.
											</CardDescription>
										</CardHeader>
										<CardContent className="space-y-4">
											<div>
												<Label>Pilih backup bulan</Label>
												<Select
													value={restoreSnapshotKey}
													onValueChange={setRestoreSnapshotKey}>
													<SelectTrigger className="mt-2">
														<SelectValue placeholder="Pilih snapshot..." />
													</SelectTrigger>
													<SelectContent>
														{backupsList.map((b) => (
															<SelectItem key={b.key} value={b.key}>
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
															description: 'Pilih bulan snapshot terlebih dahulu.',
															variant: 'destructive',
														});
														return;
													}
													setShowRestoreDialog(true);
													setRestoreOtpStep('confirm');
													setRestoreOtpCode('');
													setRestoreChallengeId('');
												}}
												disabled={restoreRequestOtpMut.isPending || restoreConfirmMut.isPending}>
												<RotateCcw className="mr-2 h-4 w-4" />
												Reset all to Backup
											</Button>
										</CardContent>
									</Card>
								)}

								<Dialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
									<DialogContent>
										<DialogHeader>
											<DialogTitle>Reset Database ke Backup</DialogTitle>
										</DialogHeader>
										<div className="space-y-4">
											<div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30">
												<p className="text-sm text-amber-800 dark:text-amber-200">
													Semua data di database utama akan diganti dengan isi backup.
													Ini tidak dapat dibatalkan.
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
												updateSettingsMutation.isPending || isLoading || !formData
											}>
											{updateSettingsMutation.isPending ? (
												<>
													<Loader2 className="mr-2 h-4 w-4 animate-spin" />
													Saving...
												</>
											) : (
												<>
													<Save className="mr-2 h-4 w-4" />
													Save Changes
												</>
											)}
										</Button>
									</div>
								)}
							</div>
						</TabsContent>

						<TabsContent value="home-images">
							<HomeImagesTab canEdit={canEditSettings} />
						</TabsContent>

						<TabsContent value="home-config">
							<HomeConfigTab canEdit={canEditHomeConfig} />
						</TabsContent>

						<TabsContent value="middleware">
							{middlewareSettings ? (
								<div className="space-y-6">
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
												<Switch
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
												<Switch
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
												<Switch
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
												<Switch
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
												<Switch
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
												<Switch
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
												<Switch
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
												<Switch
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
												<Switch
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

								{/* Change Password Section */}
								<Card>
									<CardHeader>
										<CardTitle>Change Password</CardTitle>
										<CardDescription>
											Update your account password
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
												disabled={changePasswordMutation.isPending || pwOtpLoading}>
												{changePasswordMutation.isPending || pwOtpLoading ? (
													<>
														<Loader2 className="mr-2 h-4 w-4 animate-spin" />
														{pwOtpStep === 'form' ? 'Mengirim OTP...' : 'Mengubah...'}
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
									<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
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
			activeTab !== 'appearance' &&
			canEditSettings) ||
		(activeTab === 'appearance' && (canEditSettings || canManageAnimations)) ||
		(activeTab === 'middleware' && user && user.role === 'owner') ? (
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
								Save Changes
							</>
						)}
					</Button>
				</div>
			) : null}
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
			<div className="text-sm text-muted-foreground">Loading sessions...</div>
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

// ── Home Images Tab ──

interface HomeImagesData {
	_id?: string;
	year: number;
	isActive: boolean;
	desktopMode: 'bennerfull' | 'combined';
	bennerfull: string;
	orang: string;
	banners: Record<string, string>;
}

const SLOT_LABELS: Record<string, string> = {
	bennerfull: 'Banner Full (Desktop)',
	orang: 'Foto Orang (Desktop)',
	public_relation: 'Public Relation',
	technopreneurship: 'Technopreneurship',
	intelektual: 'Intelektual',
	wakil_ketua: 'Wakil Ketua',
	ketua: 'Ketua',
	medinfo: 'Medinfo',
	religius: 'Religius',
	senor: 'Senor',
};

const BANNER_SLOTS = [
	'public_relation',
	'technopreneurship',
	'intelektual',
	'wakil_ketua',
	'ketua',
	'medinfo',
	'religius',
	'senor',
] as const;

function HomeImagesTab({ canEdit }: { canEdit: boolean }) {
	const { toast } = useToast();
	const [selectedYear, setSelectedYear] = useState<number | null>(null);
	const [newYear, setNewYear] = useState('');
	const [showNewYearInput, setShowNewYearInput] = useState(false);
	const [copyTargetYear, setCopyTargetYear] = useState('');
	const [copyOverwrite, setCopyOverwrite] = useState(false);
	const [showCopyDialog, setShowCopyDialog] = useState(false);

	const {
		data: yearsList,
		isLoading,
		refetch: refetchYears,
	} = useQuery<HomeImagesData[]>({
		queryKey: ['/api/home-images'],
		staleTime: 0,
		refetchOnMount: true,
	});

	useEffect(() => {
		if (yearsList && yearsList.length > 0 && selectedYear === null) {
			const active = yearsList.find((y) => y.isActive);
			setSelectedYear(active ? active.year : yearsList[0].year);
		}
	}, [yearsList, selectedYear]);

	const currentData = yearsList?.find((y) => y.year === selectedYear);

	const refresh = useCallback(() => {
		refetchYears();
		queryClient.invalidateQueries({ queryKey: ['/api/home-images/active'] });
	}, [refetchYears]);

	const createYearMutation = useMutation({
		mutationFn: async (year: number) => {
			const res = await apiRequest('POST', '/api/home-images', { year });
			return res.json();
		},
		onSuccess: () => {
			refresh();
			setShowNewYearInput(false);
			setNewYear('');
			toast({ title: 'Tahun baru ditambahkan' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err.message || 'Tahun sudah ada atau tidak valid',
				variant: 'destructive',
			});
		},
	});

	const setActiveMutation = useMutation({
		mutationFn: async (year: number) => {
			const res = await apiRequest(
				'POST',
				`/api/home-images/${year}/set-active`,
			);
			return res.json();
		},
		onSuccess: () => {
			refresh();
			toast({ title: 'Tahun aktif berhasil diubah' });
		},
	});

	const deleteYearMutation = useMutation({
		mutationFn: async (year: number) => {
			await apiRequest('DELETE', `/api/home-images/${year}`);
		},
		onSuccess: () => {
			setSelectedYear(null);
			refresh();
			toast({ title: 'Tahun dihapus' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal',
				description: err.message || 'Tidak bisa menghapus tahun aktif',
				variant: 'destructive',
			});
		},
	});

	const updateModeMutation = useMutation({
		mutationFn: async ({
			year,
			desktopMode,
		}: {
			year: number;
			desktopMode: string;
		}) => {
			const res = await apiRequest('PUT', `/api/home-images/${year}`, {
				desktopMode,
			});
			return res.json();
		},
		onSuccess: () => {
			refresh();
			toast({ title: 'Mode desktop diperbarui' });
		},
	});

	const copyMutation = useMutation({
		mutationFn: async ({
			sourceYear,
			targetYear,
			overwrite,
		}: {
			sourceYear: number;
			targetYear: number;
			overwrite: boolean;
		}) => {
			const res = await apiRequest(
				'POST',
				`/api/home-images/${sourceYear}/copy`,
				{ targetYear, overwrite },
			);
			return res.json();
		},
		onSuccess: () => {
			refresh();
			setShowCopyDialog(false);
			setCopyTargetYear('');
			setCopyOverwrite(false);
			toast({ title: 'Gambar berhasil di-copy' });
		},
		onError: (err: any) => {
			toast({
				title: 'Gagal copy',
				description: err.message,
				variant: 'destructive',
			});
		},
	});

	if (isLoading) {
		return (
			<div className="flex justify-center items-center h-64">
				<Loader2 className="h-8 w-8 animate-spin text-primary" />
			</div>
		);
	}

	return (
		<div className="space-y-6">
			{/* Year selector header */}
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<Image className="h-5 w-5" />
						Home Image Settings
					</CardTitle>
					<CardDescription>
						Kelola gambar banner dan foto homepage per tahun kepengurusan
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-wrap items-center gap-2">
						<Label className="mr-2">Tahun:</Label>
						{yearsList?.map((y) => (
							<Button
								key={y.year}
								variant={selectedYear === y.year ? 'default' : 'outline'}
								size="sm"
								onClick={() => setSelectedYear(y.year)}
								className="relative">
								<Calendar className="h-3.5 w-3.5 mr-1" />
								{y.year}
								{y.isActive && (
									<span className="ml-1.5 inline-flex items-center rounded-full bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700 dark:bg-green-900/40 dark:text-green-300">
										AKTIF
									</span>
								)}
							</Button>
						))}
						{canEdit && (
							<>
								{showNewYearInput ? (
									<div className="flex items-center gap-1">
										<Input
											type="number"
											placeholder="2026"
											value={newYear}
											onChange={(e) => setNewYear(e.target.value)}
											className="w-24 h-8 text-sm"
										/>
										<Button
											size="sm"
											variant="ghost"
											disabled={createYearMutation.isPending}
											onClick={() => {
												const y = parseInt(newYear, 10);
												if (y >= 2020 && y <= 2099) {
													createYearMutation.mutate(y);
												}
											}}>
											{createYearMutation.isPending ? (
												<Loader2 className="h-3.5 w-3.5 animate-spin" />
											) : (
												<CheckCircle2 className="h-3.5 w-3.5" />
											)}
										</Button>
									</div>
								) : (
									<Button
										variant="outline"
										size="sm"
										onClick={() => setShowNewYearInput(true)}>
										<Plus className="h-3.5 w-3.5 mr-1" />
										Tahun Baru
									</Button>
								)}
							</>
						)}
					</div>

					{currentData && canEdit && (
						<div className="flex flex-wrap items-center gap-2 pt-2 border-t">
							{!currentData.isActive && (
								<Button
									size="sm"
									variant="outline"
									disabled={setActiveMutation.isPending}
									onClick={() => setActiveMutation.mutate(currentData.year)}>
									{setActiveMutation.isPending ? (
										<Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
									) : (
										<CheckCircle2 className="h-3.5 w-3.5 mr-1" />
									)}
									Set Aktif
								</Button>
							)}
							<Button
								size="sm"
								variant="outline"
								onClick={() => setShowCopyDialog(true)}>
								<Copy className="h-3.5 w-3.5 mr-1" />
								Copy ke Tahun Lain
							</Button>
							{!currentData.isActive && (
								<Button
									size="sm"
									variant="destructive"
									disabled={deleteYearMutation.isPending}
									onClick={() => {
										if (
											window.confirm(
												`Hapus semua data gambar tahun ${currentData.year}?`,
											)
										) {
											deleteYearMutation.mutate(currentData.year);
										}
									}}>
									<Trash2 className="h-3.5 w-3.5 mr-1" />
									Hapus Tahun
								</Button>
							)}
						</div>
					)}
				</CardContent>
			</Card>

			{/* Desktop mode toggle */}
			{currentData && (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">Mode Desktop Banner</CardTitle>
						<CardDescription>
							Pilih tampilan banner desktop: satu gambar gabungan (bennerfull)
							atau gabungan card per-divisi
						</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="flex items-center gap-4">
							<Button
								variant={
									currentData.desktopMode === 'bennerfull'
										? 'default'
										: 'outline'
								}
								size="sm"
								disabled={!canEdit}
								onClick={() =>
									updateModeMutation.mutate({
										year: currentData.year,
										desktopMode: 'bennerfull',
									})
								}>
								Banner Full
							</Button>
							<Button
								variant={
									currentData.desktopMode === 'combined'
										? 'default'
										: 'outline'
								}
								size="sm"
								disabled={!canEdit}
								onClick={() =>
									updateModeMutation.mutate({
										year: currentData.year,
										desktopMode: 'combined',
									})
								}>
								Combined Cards
							</Button>
							{updateModeMutation.isPending && (
								<Loader2 className="h-4 w-4 animate-spin" />
							)}
						</div>
					</CardContent>
				</Card>
			)}

			{/* Desktop uploads: bennerfull + orang */}
			{currentData && (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">
							Gambar Desktop ({currentData.year})
						</CardTitle>
						<CardDescription>
							Upload banner full dan foto orang untuk tampilan desktop
						</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
							<SlotUploader
								year={currentData.year}
								slot="bennerfull"
								currentUrl={currentData.bennerfull}
								canEdit={canEdit}
								onUploaded={refresh}
							/>
							<SlotUploader
								year={currentData.year}
								slot="orang"
								currentUrl={currentData.orang}
								canEdit={canEdit}
								onUploaded={refresh}
							/>
						</div>
					</CardContent>
				</Card>
			)}

			{/* Mobile banner uploads */}
			{currentData && (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">
							Banner Mobile / Per-Divisi ({currentData.year})
						</CardTitle>
						<CardDescription>
							Upload foto per-divisi untuk slideshow mobile (urutan: kiri ke
							kanan). Juga dipakai mode &quot;Combined Cards&quot; di desktop.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
							{BANNER_SLOTS.map((slot) => (
								<SlotUploader
									key={slot}
									year={currentData.year}
									slot={slot}
									currentUrl={currentData.banners?.[slot] || ''}
									canEdit={canEdit}
									onUploaded={refresh}
								/>
							))}
						</div>
					</CardContent>
				</Card>
			)}

			{/* Copy dialog */}
			{showCopyDialog && currentData && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
					<div className="w-full max-w-md rounded-lg bg-background border border-border p-6 shadow-lg">
						<h3 className="text-lg font-semibold mb-2">
							Copy Gambar dari {currentData.year}
						</h3>
						<p className="text-sm text-muted-foreground mb-4">
							Semua gambar akan di-copy ke tahun tujuan. URL gambar tetap sama
							(shared).
						</p>
						<div className="space-y-3">
							<div>
								<Label>Tahun Tujuan</Label>
								<Input
									type="number"
									placeholder="2026"
									value={copyTargetYear}
									onChange={(e) => setCopyTargetYear(e.target.value)}
								/>
							</div>
							<div className="flex items-center gap-2">
								<Switch
									checked={copyOverwrite}
									onCheckedChange={setCopyOverwrite}
								/>
								<Label>Timpa jika tahun tujuan sudah ada</Label>
							</div>
						</div>
						<div className="mt-4 flex justify-end gap-2">
							<Button
								variant="outline"
								onClick={() => setShowCopyDialog(false)}>
								Batal
							</Button>
							<Button
								disabled={copyMutation.isPending}
								onClick={() => {
									const t = parseInt(copyTargetYear, 10);
									if (t >= 2020 && t <= 2099) {
										copyMutation.mutate({
											sourceYear: currentData.year,
											targetYear: t,
											overwrite: copyOverwrite,
										});
									}
								}}>
								{copyMutation.isPending ? (
									<Loader2 className="h-4 w-4 mr-1 animate-spin" />
								) : (
									<Copy className="h-4 w-4 mr-1" />
								)}
								Copy
							</Button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
}

function SlotUploader({
	year,
	slot,
	currentUrl,
	canEdit,
	onUploaded,
}: {
	year: number;
	slot: string;
	currentUrl: string;
	canEdit: boolean;
	onUploaded: () => void;
}) {
	const { toast } = useToast();
	const fileRef = useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const [deleting, setDeleting] = useState(false);

	const handleUpload = async (file: File) => {
		setUploading(true);
		try {
			const form = new FormData();
			form.append('image', file);
			const res = await fetch(`/api/home-images/${year}/upload/${slot}`, {
				method: 'POST',
				body: form,
				credentials: 'include',
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.message || 'Upload gagal');
			}
			onUploaded();
			toast({ title: `${SLOT_LABELS[slot] || slot} berhasil diupload` });
		} catch (err: any) {
			toast({
				title: 'Upload Gagal',
				description: err.message,
				variant: 'destructive',
			});
		} finally {
			setUploading(false);
			if (fileRef.current) fileRef.current.value = '';
		}
	};

	const handleDelete = async () => {
		if (!currentUrl) return;
		if (!window.confirm(`Hapus gambar untuk ${SLOT_LABELS[slot] || slot}?`)) return;
		setDeleting(true);
		try {
			const res = await fetch(`/api/home-images/${year}/slot/${slot}`, {
				method: 'DELETE',
				credentials: 'include',
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({}));
				throw new Error(err.message || 'Hapus gagal');
			}
			onUploaded();
			toast({ title: `${SLOT_LABELS[slot] || slot} berhasil dihapus` });
		} catch (err: any) {
			toast({
				title: 'Hapus Gagal',
				description: err.message,
				variant: 'destructive',
			});
		} finally {
			setDeleting(false);
		}
	};

	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		if (file && file.type.startsWith('image/')) handleUpload(file);
	};

	return (
		<div className="space-y-2">
			<Label className="text-sm font-medium">
				{SLOT_LABELS[slot] || slot}
			</Label>
			<div
				className="relative border-2 border-dashed rounded-lg overflow-hidden group"
				onDragOver={(e) => e.preventDefault()}
				onDrop={canEdit ? handleDrop : undefined}>
				{currentUrl ? (
					<img
						src={`${currentUrl}?t=${Date.now()}`}
						alt={slot}
						className="w-full h-32 object-cover bg-muted"
					/>
				) : (
					<div className="w-full h-32 bg-muted flex items-center justify-center text-muted-foreground text-sm">
						Belum ada gambar
					</div>
				)}
				{canEdit && (
					<div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
						{uploading || deleting ? (
							<Loader2 className="h-6 w-6 text-white animate-spin" />
						) : (
							<div className="flex items-center gap-2">
								<button
									type="button"
									className="flex items-center gap-1.5 text-white text-sm font-medium bg-white/20 backdrop-blur-sm rounded-lg px-3 py-1.5 hover:bg-white/30 transition"
									onClick={() => fileRef.current?.click()}>
									<Upload className="h-4 w-4" />
									Upload
								</button>
								{currentUrl && (
									<button
										type="button"
										className="flex items-center gap-1.5 text-white text-sm font-medium bg-red-500/70 backdrop-blur-sm rounded-lg px-3 py-1.5 hover:bg-red-500/85 transition"
										onClick={handleDelete}>
										<Trash2 className="h-4 w-4" />
										Hapus
									</button>
								)}
							</div>
						)}
					</div>
				)}
			</div>
			<input
				ref={fileRef}
				type="file"
				accept="image/*"
				className="hidden"
				onChange={(e) => {
					const file = e.target.files?.[0];
					if (file) handleUpload(file);
				}}
			/>
		</div>
	);
}

import {
	DndContext,
	closestCenter,
	KeyboardSensor,
	PointerSensor,
	useSensor,
	useSensors,
	type DragEndEvent,
} from '@dnd-kit/core';
import {
	arrayMove,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import {
	ALL_SECTION_BLOCKS,
	ALL_SUBITEM_BLOCKS,
	ALL_NAVBAR_ITEMS,
	DEFAULT_HOME_CONFIG,
	type HomeBlockItem,
	type HomeNavbarItem,
	type HomeConfig,
} from '../../../../shared/schema';

function SortableBlockRow({
	item,
	label,
	kind,
	canEdit,
	onToggle,
	onModeChange,
}: {
	item: HomeBlockItem;
	label: string;
	kind: 'section' | 'subItem';
	canEdit: boolean;
	onToggle: () => void;
	onModeChange?: (mode: 'summary' | 'full') => void;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
	const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

	return (
		<div ref={setNodeRef} style={style} className="flex items-center gap-2 py-2.5 px-3 border rounded-lg bg-card mb-2">
			<button {...attributes} {...listeners} className="cursor-grab touch-none text-muted-foreground hover:text-foreground" disabled={!canEdit} aria-label="Drag">
				<GripVertical className="h-4 w-4" />
			</button>
			<div className="flex-1 min-w-0">
				<p className="text-sm font-medium truncate">{label}</p>
				{kind === 'subItem' && <span className="text-xs text-muted-foreground">Sub-item</span>}
			</div>
			{kind === 'subItem' && onModeChange && (
				<Select value={item.renderMode || 'summary'} onValueChange={(v) => onModeChange(v as 'summary' | 'full')} disabled={!canEdit}>
					<SelectTrigger className="w-28 h-8 text-xs"><SelectValue /></SelectTrigger>
					<SelectContent>
						<SelectItem value="summary">Ringkasan</SelectItem>
						<SelectItem value="full">Penuh</SelectItem>
					</SelectContent>
				</Select>
			)}
			<Switch checked={item.visible} onCheckedChange={onToggle} disabled={!canEdit} />
		</div>
	);
}

function SortableNavRow({
	item,
	label,
	canEdit,
	onToggle,
}: {
	item: HomeNavbarItem;
	label: string;
	canEdit: boolean;
	onToggle: () => void;
}) {
	const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
	const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

	return (
		<div ref={setNodeRef} style={style} className="flex items-center gap-2 py-2.5 px-3 border rounded-lg bg-card mb-2">
			<button {...attributes} {...listeners} className="cursor-grab touch-none text-muted-foreground hover:text-foreground" disabled={!canEdit} aria-label="Drag">
				<GripVertical className="h-4 w-4" />
			</button>
			<p className="flex-1 text-sm font-medium">{label}</p>
			<Switch checked={item.visible} onCheckedChange={onToggle} disabled={!canEdit} />
		</div>
	);
}

const blockLabel = (id: string): string => {
	const sec = ALL_SECTION_BLOCKS.find((s) => s.id === id);
	if (sec) return sec.label;
	const sub = ALL_SUBITEM_BLOCKS.find((s) => s.id === id);
	if (sub) return sub.label;
	return id;
};

const navLabel = (id: string): string => {
	const n = ALL_NAVBAR_ITEMS.find((x) => x.id === id);
	return n ? n.label : id;
};

function HomeConfigTab({ canEdit }: { canEdit: boolean }) {
	const { toast } = useToast();
	const [showAddBlock, setShowAddBlock] = useState(false);

	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
		useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
	);

	const { data: settings, isLoading } = useQuery<{ homeConfig?: HomeConfig }>({
		queryKey: ['/api/settings'],
		staleTime: 0,
	});

	const buildInitial = useCallback((): HomeConfig => {
		if (settings?.homeConfig?.blocks?.length) {
			// Ensure all navbar items exist in form state.
			// This prevents older saved configs from missing newly added items (e.g. `prodi`).
			const currentNavbar = settings.homeConfig.navbar?.length
				? settings.homeConfig.navbar
				: [];
			const currentIds = new Set(currentNavbar.map((n) => n.id));
			const missing = DEFAULT_HOME_CONFIG.navbar.filter((n) => !currentIds.has(n.id));
			const mergedNavbar = [...currentNavbar, ...missing];

			return {
				blocks: settings.homeConfig.blocks,
				navbar: mergedNavbar,
				showDashboardLink: settings.homeConfig.showDashboardLink ?? true,
			};
		}
		return DEFAULT_HOME_CONFIG;
	}, [settings]);

	const [formBlocks, setFormBlocks] = useState<HomeBlockItem[]>([]);
	const [formNavbar, setFormNavbar] = useState<HomeNavbarItem[]>([]);
	const [formShowDashLink, setFormShowDashLink] = useState(true);

	useEffect(() => {
		const cfg = buildInitial();
		setFormBlocks(cfg.blocks);
		setFormNavbar(cfg.navbar);
		setFormShowDashLink(cfg.showDashboardLink);
	}, [buildInitial]);

	const mutation = useMutation({
		mutationFn: async (data: HomeConfig) => {
			const res = await apiRequest('PUT', '/api/settings/home-config', data);
			return res.json();
		},
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
			toast({ title: 'Berhasil', description: 'Pengaturan beranda berhasil disimpan.' });
		},
		onError: (err: any) => {
			toast({ title: 'Gagal', description: err?.message || 'Gagal menyimpan pengaturan beranda.', variant: 'destructive' });
		},
	});

	const handleBlockDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (!over || active.id === over.id) return;
		setFormBlocks((prev) => {
			const oldIdx = prev.findIndex((b) => b.id === active.id);
			const newIdx = prev.findIndex((b) => b.id === over.id);
			return arrayMove(prev, oldIdx, newIdx);
		});
	};

	const handleNavDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (!over || active.id === over.id) return;
		setFormNavbar((prev) => {
			const oldIdx = prev.findIndex((n) => n.id === active.id);
			const newIdx = prev.findIndex((n) => n.id === over.id);
			return arrayMove(prev, oldIdx, newIdx);
		});
	};

	const toggleBlock = (id: string) => {
		if (!canEdit) return;
		setFormBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)));
	};

	const setBlockMode = (id: string, mode: 'summary' | 'full') => {
		if (!canEdit) return;
		setFormBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, renderMode: mode } : b)));
	};

	const toggleNav = (id: string) => {
		if (!canEdit) return;
		setFormNavbar((prev) => prev.map((n) => (n.id === id ? { ...n, visible: !n.visible } : n)));
	};

	const addBlock = (id: string, kind: 'section' | 'subItem') => {
		if (!canEdit) return;
		if (formBlocks.some((b) => b.id === id)) return;
		setFormBlocks((prev) => [...prev, { id, kind, visible: true, renderMode: kind === 'subItem' ? 'summary' : undefined }]);
		setShowAddBlock(false);
	};

	const removeBlock = (id: string) => {
		if (!canEdit) return;
		setFormBlocks((prev) => prev.filter((b) => b.id !== id));
	};

	const availableSections = ALL_SECTION_BLOCKS.filter((s) => !formBlocks.some((b) => b.id === s.id));
	const availableSubItems = ALL_SUBITEM_BLOCKS.filter((s) => !formBlocks.some((b) => b.id === s.id));

	if (isLoading) {
		return (
			<div className="flex justify-center items-center h-64">
				<Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
			</div>
		);
	}

	return (
		<div className="space-y-6">
			{!canEdit && (
				<div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md">
					<p className="text-sm text-yellow-800 dark:text-yellow-200">
						Kamu hanya bisa melihat pengaturan beranda. Hubungi owner/admin untuk mendapatkan permission <strong>home_settings.edit</strong>.
					</p>
				</div>
			)}

			<Card>
				<CardHeader>
					<div className="flex items-center justify-between">
						<div>
							<CardTitle>Urutan Beranda</CardTitle>
							<CardDescription>
								Drag & drop untuk mengatur urutan tampilan di halaman beranda. Toggle untuk show/hide. Untuk sub-item, pilih mode tampilan (Ringkasan / Penuh).
							</CardDescription>
						</div>
						{canEdit && (
							<Button variant="outline" size="sm" onClick={() => setShowAddBlock(!showAddBlock)}>
								<Plus className="h-4 w-4 mr-1" />
								Tambah
							</Button>
						)}
					</div>
				</CardHeader>
				<CardContent>
					{showAddBlock && (
						<div className="mb-4 p-3 border rounded-lg bg-muted/30 space-y-3">
							<p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Pilih block untuk ditambahkan:</p>
							{availableSections.length > 0 && (
								<div>
									<p className="text-xs text-muted-foreground mb-1">Section utama</p>
									<div className="flex flex-wrap gap-1.5">
										{availableSections.map((s) => (
											<Button key={s.id} variant="outline" size="sm" className="text-xs h-7" onClick={() => addBlock(s.id, 'section')}>
												{s.label}
											</Button>
										))}
									</div>
								</div>
							)}
							{availableSubItems.length > 0 && (
								<div>
									<p className="text-xs text-muted-foreground mb-1">Sub-item (dropdown)</p>
									<div className="flex flex-wrap gap-1.5">
										{availableSubItems.map((s) => (
											<Button key={s.id} variant="outline" size="sm" className="text-xs h-7" onClick={() => addBlock(s.id, 'subItem')}>
												{s.label}
											</Button>
										))}
									</div>
								</div>
							)}
							{availableSections.length === 0 && availableSubItems.length === 0 && (
								<p className="text-sm text-muted-foreground">Semua block sudah ditambahkan.</p>
							)}
						</div>
					)}

					<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleBlockDragEnd}>
						<SortableContext items={formBlocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
							{formBlocks.map((block) => (
								<div key={block.id} className="group relative">
									<SortableBlockRow
										item={block}
										label={blockLabel(block.id)}
										kind={block.kind}
										canEdit={canEdit}
										onToggle={() => toggleBlock(block.id)}
										onModeChange={block.kind === 'subItem' ? (mode) => setBlockMode(block.id, mode) : undefined}
									/>
									{canEdit && (
										<button
											onClick={() => removeBlock(block.id)}
											className="absolute -right-2 -top-2 hidden group-hover:flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground text-xs"
											aria-label="Hapus">
											&times;
										</button>
									)}
								</div>
							))}
						</SortableContext>
					</DndContext>

					{formBlocks.length === 0 && (
						<p className="text-sm text-muted-foreground text-center py-8">Belum ada block. Klik "Tambah" untuk menambahkan.</p>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Navbar</CardTitle>
					<CardDescription>
						Drag & drop untuk mengatur urutan dan show/hide item navigasi utama di halaman publik. Dropdown children mengikuti parent.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleNavDragEnd}>
						<SortableContext items={formNavbar.map((n) => n.id)} strategy={verticalListSortingStrategy}>
							{formNavbar.map((navItem) => (
								<SortableNavRow
									key={navItem.id}
									item={navItem}
									label={navLabel(navItem.id)}
									canEdit={canEdit}
									onToggle={() => toggleNav(navItem.id)}
								/>
							))}
						</SortableContext>
					</DndContext>

					<div className="flex items-center justify-between py-2.5 px-3 border rounded-lg bg-card mt-2">
						<p className="text-sm font-medium">Link Dashboard (di dropdown user)</p>
						<Switch checked={formShowDashLink} onCheckedChange={(v) => canEdit && setFormShowDashLink(v)} disabled={!canEdit} />
					</div>
				</CardContent>
			</Card>

			{canEdit && (
				<div className="flex justify-end">
					<Button
						onClick={() => mutation.mutate({ blocks: formBlocks, navbar: formNavbar, showDashboardLink: formShowDashLink })}
						disabled={mutation.isPending}>
						{mutation.isPending ? (
							<>
								<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								Menyimpan...
							</>
						) : (
							<>
								<Save className="mr-2 h-4 w-4" />
								Simpan Pengaturan Beranda
							</>
						)}
					</Button>
				</div>
			)}
		</div>
	);
}
