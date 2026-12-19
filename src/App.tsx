import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  Clock,
  FilePlus2,
  History,
  IdCard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Unplug,
  UserCheck,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminSettingsView } from './components/AdminSettingsView';
import { ClaimDetailModal } from './components/ClaimDetailModal';
import { ClaimFormModal } from './components/ClaimFormModal';
import { EmployeeDashboard } from './components/EmployeeDashboard';
import { EmployeeProfileView } from './components/EmployeeProfileView';
import { LegalView } from './components/LegalView';
import { LoginView } from './components/LoginView';
import { OvertimeDashboard } from './components/OvertimeDashboard';
import { OvertimeDetailModal } from './components/OvertimeDetailModal';
import { OvertimeFormModal } from './components/OvertimeFormModal';
import type {
  OvertimeRecapAdjustment,
  OvertimeRecapAdjustmentResult,
} from './components/OvertimeRecapAdjustmentModal';
import { SegmentedTabOption, SegmentedTabs } from './components/SegmentedTabs';
import { SetupView } from './components/SetupView';
import {
  getVerifiedIdToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/firebaseAuth';
import {
  clearStoredScriptUrl,
  adjustApprovedOvertime,
  getStoredScriptUrl,
  loadWorkspaceBundle,
  pingAppsScript,
  saveConfigValues,
  saveEmployeeBankProfile,
  saveWhitelistUsers,
  setStoredScriptUrl,
  submitAdminDecision,
  submitNewClaim,
  submitNewOvertime,
  submitOvertimeEdit,
  submitOvertimeDecision,
  submitRevisionClaim,
} from './services/googleWorkspace';
import {
  AppConfig,
  ClaimFormPayload,
  OvertimeFormPayload,
  OvertimeRecord,
  ReimbursementClaim,
  WhitelistUser,
  WorkspaceBundle,
} from './types/reimbursement';

type ActiveTab =
  | 'employee_history'
  | 'employee_overtime'
  | 'employee_profile'
  | 'supervisor_overtime'
  | 'admin_queue'
  | 'overtime_overview'
  | 'admin_settings';

export default function App() {
  const legalPage =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('page')
      : null;
  if (legalPage === 'privacy' || legalPage === 'terms') {
    return <LegalView page={legalPage} />;
  }
  return <MainApp />;
}

function MainApp() {
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [scriptUrl, setScriptUrl] = useState<string>(() =>
    getStoredScriptUrl()
  );
  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('employee_history');
  const [formOpen, setFormOpen] = useState(false);
  const [overtimeFormOpen, setOvertimeFormOpen] = useState(false);
  const [editingClaim, setEditingClaim] = useState<ReimbursementClaim | null>(null);
  const [editingOvertime, setEditingOvertime] = useState<OvertimeRecord | null>(null);
  const [inspectingClaim, setInspectingClaim] =
    useState<ReimbursementClaim | null>(null);
  const [inspectingOvertime, setInspectingOvertime] =
    useState<OvertimeRecord | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('people_space_sidebar_open');
    if (saved === 'false') return false;
    return true;
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isReadOnly = Boolean(bundle?.config?.maintenanceMode);
  const maintenanceMessage =
    bundle?.config?.maintenanceMessage?.trim() ||
    'Sistem sedang dalam pemeliharaan untuk pembaruan data. Untuk sementara semua pengguna hanya dapat melihat data dan tidak dapat membuat atau mengubah pengajuan.';

  const setSidebarVisible = useCallback((next: boolean) => {
    setIsSidebarOpen(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('people_space_sidebar_open', String(next));
    }
  }, []);

  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const refreshWorkspace = useCallback(
    async (targetUrl: string, currentUser: User) => {
      if (!targetUrl || !currentUser.email) return;

      setIsLoadingData(true);
      setDataError(null);
      try {
        let loaded: WorkspaceBundle;
        try {
          const idToken = await getVerifiedIdToken();
          loaded = await loadWorkspaceBundle(targetUrl, idToken);
        } catch (firstErr) {
          const msg = firstErr instanceof Error ? firstErr.message : '';
          if (
            msg.includes('INVALID_ID_TOKEN') ||
            msg.includes('TOKEN_EXPIRED')
          ) {
            const freshToken = await getVerifiedIdToken(true);
            loaded = await loadWorkspaceBundle(targetUrl, freshToken);
          } else {
            throw firstErr;
          }
        }
        setBundle(loaded);

        const isFinanceOnly = loaded.resolvedRole === 'admin_1';
        const canReimburseAdmin =
          loaded.resolvedRole === 'super_admin' ||
          loaded.resolvedRole === 'admin_1' ||
          loaded.resolvedRole === 'admin_2' ||
          loaded.resolvedRole === 'setup_owner';
        const canPersonal =
          loaded.resolvedRole === 'karyawan' ||
          ((loaded.resolvedRole === 'super_admin' ||
            loaded.resolvedRole === 'setup_owner') &&
            Boolean(loaded.currentUserProfile));
        const canSettings = canReimburseAdmin;
        const canSupOvt =
          !isFinanceOnly &&
          (loaded.resolvedRole === 'admin_2' || loaded.isSupervisor);
        const canHrOvt =
          !isFinanceOnly &&
          (loaded.resolvedRole === 'hr' ||
            loaded.resolvedRole === 'super_admin' ||
            loaded.resolvedRole === 'setup_owner');

        setActiveTab((prev) => {
          const isValid =
            (prev === 'employee_history' && canPersonal) ||
            (prev === 'employee_overtime' && canPersonal) ||
            (prev === 'employee_profile' &&
              loaded.resolvedRole === 'karyawan' &&
              Boolean(loaded.currentUserProfile)) ||
            (prev === 'supervisor_overtime' && canSupOvt) ||
            (prev === 'admin_queue' && canReimburseAdmin) ||
            (prev === 'overtime_overview' && canHrOvt) ||
            (prev === 'admin_settings' && canSettings);
          if (isValid) return prev;

          if (
            loaded.resolvedRole === 'super_admin' ||
            loaded.resolvedRole === 'admin_1' ||
            loaded.resolvedRole === 'admin_2'
          ) {
            return 'admin_queue';
          }
          if (loaded.resolvedRole === 'hr') {
            return 'overtime_overview';
          }
          if (loaded.resolvedRole === 'setup_owner') {
            return 'admin_settings';
          }
          return 'employee_history';
        });
      } catch (err) {
        setDataError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data dari backend Kode.gs.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
        const url = getStoredScriptUrl();
        if (url) {
          setScriptUrl(url);
          refreshWorkspace(url, authedUser);
        }
      },
      () => {
        setNeedsAuth(true);
        setBundle(null);
      }
    );
    return () => unsubscribe();
  }, [refreshWorkspace]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const authedUser = await googleSignIn();
      setUser(authedUser);
      setNeedsAuth(false);
      const url = getStoredScriptUrl();
      if (url) {
        setScriptUrl(url);
        await refreshWorkspace(url, authedUser);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Pastikan pop-up diizinkan.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setBundle(null);
    setNeedsAuth(true);
  };

  const handleConnectScriptUrl = async (newUrl: string) => {
    if (!user) return;
    setIsLoadingData(true);
    setDataError(null);
    try {
      await pingAppsScript(newUrl);
      setStoredScriptUrl(newUrl);
      setScriptUrl(newUrl);
      await refreshWorkspace(newUrl, user);
      showToast('Berhasil terhubung ke backend Kode.gs.');
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke URL Web App Kode.gs.'
      );
      setIsLoadingData(false);
    }
  };

  const handleDisconnectScriptUrl = () => {
    clearStoredScriptUrl();
    setScriptUrl('');
    setBundle(null);
    setDataError(null);
  };

  const handleSubmitClaim = async (
    payload: ClaimFormPayload,
    claimToEdit: ReimbursementClaim | null
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user?.email || !bundle) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      if (claimToEdit) {
        await submitRevisionClaim(scriptUrl, idToken, claimToEdit, payload);
        showToast(`Perubahan klaim ${claimToEdit.id} berhasil disimpan.`);
      } else {
        const claimId = await submitNewClaim(scriptUrl, idToken, payload);
        showToast(`Pengajuan ${claimId} berhasil disimpan ke Spreadsheet.`);
      }
      setFormOpen(false);
      setEditingClaim(null);
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleAdminDecision = async (
    claim: ReimbursementClaim,
    _adminSlot: 'admin_1' | 'admin_2',
    decision: 'APPROVED' | 'REJECTED',
    note: string
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      await submitAdminDecision(scriptUrl, idToken, claim.id, decision, note);
      showToast(
        decision === 'APPROVED'
          ? `Klaim ${claim.id} berhasil disetujui.`
          : `Klaim ${claim.id} dikembalikan ke karyawan untuk revisi.`
      );
      setInspectingClaim(null);
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Gagal menyimpan keputusan admin.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleSubmitOvertime = async (
    payload: OvertimeFormPayload,
    overtimeToEdit: OvertimeRecord | null
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user?.email || !bundle) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      if (overtimeToEdit) {
        await submitOvertimeEdit(scriptUrl, idToken, overtimeToEdit, payload);
        showToast(`Perubahan overtime ${overtimeToEdit.id} berhasil disimpan.`);
      } else {
        const overtimeId = await submitNewOvertime(scriptUrl, idToken, payload);
        showToast(`Pengajuan overtime ${overtimeId} berhasil disimpan ke Spreadsheet.`);
      }
      setOvertimeFormOpen(false);
      setEditingOvertime(null);
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan overtime.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveEmployeeProfile = async (
    bankName: string,
    bankAccountNumber: string
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user || bundle?.resolvedRole !== 'karyawan') return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      await saveEmployeeBankProfile(
        scriptUrl,
        idToken,
        bankName,
        bankAccountNumber
      );
      showToast('Profil rekening berhasil diperbarui.');
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Gagal menyimpan profil rekening.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleOvertimeDecision = async (
    overtime: OvertimeRecord,
    actorType: 'supervisor',
    decision: 'APPROVED' | 'REJECTED',
    note: string,
    approvedHours?: number
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      await submitOvertimeDecision(
        scriptUrl,
        idToken,
        overtime.id,
        actorType,
        decision,
        note,
        approvedHours
      );
      showToast(
        decision === 'APPROVED'
          ? `Overtime ${overtime.id} berhasil disetujui.`
          : `Overtime ${overtime.id} telah ditolak.`
      );
      setInspectingOvertime(null);
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan keputusan overtime.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleAdjustApprovedOvertime = async (
    overtime: OvertimeRecord,
    approvedHours: number,
    note: string
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      const notificationSent = await adjustApprovedOvertime(
        scriptUrl,
        idToken,
        overtime.id,
        approvedHours,
        note
      );
      showToast(
        notificationSent
          ? `Jam overtime ${overtime.id} diperbarui dan karyawan sudah diberi tahu.`
          : `Jam overtime ${overtime.id} diperbarui, tetapi email pemberitahuan gagal dikirim.`
      );
      setInspectingOvertime(null);
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui jam overtime yang disetujui.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleAdjustApprovedOvertimes = async (
    adjustments: OvertimeRecapAdjustment[]
  ): Promise<OvertimeRecapAdjustmentResult> => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return {
        succeeded: 0,
        failures: adjustments.map(({ overtime }) => ({
          overtimeId: overtime.id,
          message: maintenanceMessage,
        })),
        notificationFailures: 0,
      };
    }
    if (!user) throw new Error('Sesi pengguna tidak tersedia.');
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      const failures: OvertimeRecapAdjustmentResult['failures'] = [];
      let succeeded = 0;
      let notificationFailures = 0;

      for (const adjustment of adjustments) {
        try {
          const notificationSent = await adjustApprovedOvertime(
            scriptUrl,
            idToken,
            adjustment.overtime.id,
            adjustment.approvedHours,
            adjustment.note
          );
          succeeded += 1;
          if (!notificationSent) notificationFailures += 1;
        } catch (error) {
          failures.push({
            overtimeId: adjustment.overtime.id,
            message:
              error instanceof Error
                ? error.message
                : 'Gagal menyimpan koreksi durasi overtime.',
          });
        }
      }

      if (succeeded > 0) {
        await refreshWorkspace(scriptUrl, user);
      }
      showToast(
        failures.length > 0
          ? `${succeeded} koreksi tersimpan, ${failures.length} gagal. Periksa dan ulangi pengajuan yang gagal.`
          : notificationFailures > 0
            ? `${succeeded} koreksi tersimpan; email pemberitahuan gagal untuk ${notificationFailures} pengajuan.`
            : `${succeeded} koreksi total jam tersimpan dan karyawan sudah diberi tahu.`
      );
      return { succeeded, failures, notificationFailures };
    } finally {
      setIsMutating(false);
    }
  };

  const handleBulkOvertimeDecision = async (
    overtimes: OvertimeRecord[],
    decision: 'APPROVED' | 'REJECTED',
    note: string
  ) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return {
        succeeded: 0,
        failures: overtimes.map((overtime) => ({
          overtimeId: overtime.id,
          message: maintenanceMessage,
        })),
      };
    }
    if (!user) throw new Error('Sesi pengguna tidak tersedia.');

    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      const failures: Array<{ overtimeId: string; message: string }> = [];
      let succeeded = 0;

      for (const overtime of overtimes) {
        try {
          await submitOvertimeDecision(
            scriptUrl,
            idToken,
            overtime.id,
            'supervisor',
            decision,
            note
          );
          succeeded += 1;
        } catch (error) {
          failures.push({
            overtimeId: overtime.id,
            message:
              error instanceof Error
                ? error.message
                : 'Gagal menyimpan keputusan overtime.',
          });
        }
      }

      if (succeeded > 0) {
        await refreshWorkspace(scriptUrl, user);
      }

      return { succeeded, failures };
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveConfig = async (nextConfig: AppConfig) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      await saveConfigValues(scriptUrl, idToken, nextConfig);
      showToast('Konfigurasi Admin & Drive berhasil disimpan ke Spreadsheet.');
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleSaveUsers = async (nextUsers: WhitelistUser[]) => {
    if (isReadOnly) {
      setDataError(maintenanceMessage);
      return;
    }
    if (!user) return;
    setIsMutating(true);
    setDataError(null);
    try {
      const idToken = await getVerifiedIdToken();
      await saveWhitelistUsers(scriptUrl, idToken, nextUsers);
      showToast('Daftar email karyawan berhasil diperbarui di Spreadsheet.');
      await refreshWorkspace(scriptUrl, user);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Gagal menyimpan daftar pengguna.'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const currentEmailLower = (user?.email || '').toLowerCase();

  const myPersonalClaims = useMemo(
    () =>
      (bundle?.claims || []).filter(
        (c) => c.employeeEmail.toLowerCase() === currentEmailLower
      ),
    [bundle?.claims, currentEmailLower]
  );

  const myPersonalOvertimes = useMemo(
    () =>
      (bundle?.overtimes || []).filter(
        (o) => o.employeeEmail.toLowerCase() === currentEmailLower
      ),
    [bundle?.overtimes, currentEmailLower]
  );

  const subordinateEmailSet = useMemo(() => {
    const set = new Set<string>();
    (bundle?.users || []).forEach((u) => {
      if (
        u.active &&
        (u.supervisorEmail || '').toLowerCase() === currentEmailLower
      ) {
        set.add(u.email.toLowerCase());
      }
    });
    return set;
  }, [bundle?.users, currentEmailLower]);

  const activeResolvedRole = bundle?.resolvedRole || 'karyawan';

  const supervisorOvertimes = useMemo(() => {
    if (activeResolvedRole === 'admin_1') return [];
    if (activeResolvedRole === 'admin_2') return bundle?.overtimes || [];
    return (bundle?.overtimes || []).filter(
      (o) =>
        o.supervisorEmail.toLowerCase() === currentEmailLower ||
        subordinateEmailSet.has(o.employeeEmail.toLowerCase())
    );
  }, [activeResolvedRole, bundle?.overtimes, currentEmailLower, subordinateEmailSet]);

  const supervisorPendingCount = useMemo(
    () =>
      supervisorOvertimes.filter(
        (o) =>
          o.overallStatus !== 'Disetujui' &&
          o.overallStatus !== 'Ditolak Atasan' &&
          o.statusSupervisor === 'PENDING'
      ).length,
    [supervisorOvertimes]
  );

  if (needsAuth || !user) {
    return (
      <LoginView
        onLogin={handleLogin}
        isLoggingIn={isLoggingIn}
        errorMessage={authError}
      />
    );
  }

  if (!scriptUrl || (!bundle && !isLoadingData && dataError)) {
    return (
      <SetupView
        mode="needs_script_url"
        userEmail={user.email || ''}
        userName={user.displayName || user.email || ''}
        currentScriptUrl={scriptUrl}
        isLoading={isLoadingData}
        errorMessage={dataError}
        onConnectScriptUrl={handleConnectScriptUrl}
        onRetryLoad={() => refreshWorkspace(scriptUrl, user)}
        onDisconnectScriptUrl={handleDisconnectScriptUrl}
        onLogout={handleLogout}
      />
    );
  }

  if (bundle?.resolvedRole === 'unregistered') {
    return (
      <SetupView
        mode="unregistered"
        userEmail={user.email || ''}
        userName={user.displayName || user.email || ''}
        currentScriptUrl={scriptUrl}
        isLoading={isLoadingData}
        errorMessage={dataError}
        onConnectScriptUrl={handleConnectScriptUrl}
        onRetryLoad={() => refreshWorkspace(scriptUrl, user)}
        onDisconnectScriptUrl={handleDisconnectScriptUrl}
        onLogout={handleLogout}
      />
    );
  }

  const role = bundle?.resolvedRole || 'karyawan';
  const isFinanceOnly = role === 'admin_1';
  const isSoleOvertimeApprover = role === 'admin_2';
  const isSupervisor =
    !isFinanceOnly &&
    role !== 'hr' &&
    (isSoleOvertimeApprover || Boolean(bundle?.isSupervisor));
  const canViewReimbursementAdmin =
    role === 'super_admin' ||
    role === 'admin_1' ||
    role === 'admin_2' ||
    role === 'setup_owner';
  const canManageSettings = canViewReimbursementAdmin;
  const canViewPersonalTabs =
    role === 'karyawan' ||
    ((role === 'super_admin' ||
      role === 'setup_owner') &&
      Boolean(bundle?.currentUserProfile));
  const canEditEmployeeProfile =
    role === 'karyawan' && Boolean(bundle?.currentUserProfile);
  const canViewHrOvertime =
    !isFinanceOnly &&
    (role === 'hr' || role === 'super_admin' || role === 'setup_owner');

  const admin1Name = bundle?.config.admin1Name || 'Admin Finance';
  const admin2Name = bundle?.config.admin2Name || 'Mba Mia';
  const hrOvertimeName = bundle?.config.hrOvertimeName || 'HR Overtime';

  const roleDisplayLabel =
    role === 'super_admin'
      ? 'Super Admin'
      : role === 'admin_1'
        ? 'Admin Finance'
        : role === 'admin_2'
          ? 'Admin HRGA'
          : role === 'hr'
            ? 'HR · Overtime'
            : role === 'setup_owner'
              ? 'Setup Owner'
              : isSupervisor
                ? 'Karyawan · Atasan'
                : 'Karyawan';

  const currentBreadcrumb =
    activeTab === 'admin_queue'
      ? 'Daftar Reimbursement'
      : activeTab === 'overtime_overview'
        ? 'Daftar Overtime'
        : activeTab === 'supervisor_overtime'
          ? 'Persetujuan Overtime Tim'
          : activeTab === 'employee_overtime'
            ? 'Riwayat Overtime Saya'
            : activeTab === 'employee_profile'
              ? 'Profil Karyawan'
              : activeTab === 'admin_settings'
                ? 'Pengaturan & Whitelist'
                : 'Riwayat Reimbursement Saya';

  const showMobileBottomCta =
    canViewPersonalTabs &&
    (activeTab === 'employee_history' || activeTab === 'employee_overtime');

  const mobileNavOptions: Array<SegmentedTabOption<ActiveTab>> = [
    ...(canViewPersonalTabs
      ? [
        {
          value: 'employee_history' as ActiveTab,
          label: 'Riwayat Reimbursement',
        },
        {
          value: 'employee_overtime' as ActiveTab,
          label: 'Overtime Saya',
        },
        ...(canEditEmployeeProfile
          ? [
            {
              value: 'employee_profile' as ActiveTab,
              label: 'Profil',
            },
          ]
          : []),
      ]
      : []),
    ...(isSupervisor
      ? [
        {
          value: 'supervisor_overtime' as ActiveTab,
          label:
            supervisorPendingCount > 0
              ? `Overtime Tim (${supervisorPendingCount})`
              : 'Overtime Tim',
        },
      ]
      : []),
    ...(canViewReimbursementAdmin
      ? [{ value: 'admin_queue' as ActiveTab, label: 'Daftar Reimbursement' }]
      : []),
    ...(canViewHrOvertime
      ? [
        {
          value: 'overtime_overview' as ActiveTab,
          label: 'Daftar Overtime',
        },
      ]
      : []),
    ...(canManageSettings
      ? [{ value: 'admin_settings' as ActiveTab, label: 'Pengaturan & Whitelist' }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-[#272422] flex flex-col md:flex-row">
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0a172e]/55 backdrop-blur-[1px] md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (#0a172e Midnight Navy): slide-over drawer on mobile, collapsible sidebar on desktop */}
      {(isSidebarOpen || isMobileMenuOpen) && (
        <aside
          className={`${isMobileMenuOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-[320px] shadow-2xl'
            : 'hidden'
            } ${isSidebarOpen
              ? 'md:sticky md:top-0 md:h-screen md:flex md:w-[320px] md:overflow-hidden md:shadow-none'
              : 'md:hidden'
            } shrink-0 bg-[#0a172e] text-white flex-col justify-between overflow-y-auto`}
        >
          <div>
            <div className="border-b border-white/10 px-5 py-4 flex items-center justify-between gap-3">
              <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
                People Space
              </span>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Tutup menu navigasi"
                title="Tutup menu"
                className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white shrink-0 md:hidden"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarVisible(false)}
                aria-label="Tutup sidebar"
                aria-expanded={true}
                title="Tutup sidebar"
                className="hidden md:inline-flex rounded-md p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white shrink-0"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>

            <nav className="p-4 space-y-1.5" aria-label="Navigasi utama">
              {canViewPersonalTabs && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('employee_history')}
                    className={`flex w-full items-center gap-3 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'employee_history'
                      ? 'bg-[#033367] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                  >
                    <History className="h-4 w-4 shrink-0 text-[#ef8423]" />
                    <span>Riwayat Reimbursement</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('employee_overtime')}
                    className={`flex w-full items-center gap-3 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'employee_overtime'
                      ? 'bg-[#033367] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                  >
                    <Clock className="h-4 w-4 shrink-0 text-[#ef8423]" />
                    <span>Overtime Saya</span>
                  </button>
                  {canEditEmployeeProfile && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('employee_profile')}
                      className={`flex w-full items-center gap-3 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'employee_profile'
                        ? 'bg-[#033367] text-white'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                    >
                      <IdCard className="h-4 w-4 shrink-0 text-[#ef8423]" />
                      <span>Profil Karyawan</span>
                    </button>
                  )}
                </>
              )}

              {isSupervisor && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('supervisor_overtime')}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'supervisor_overtime'
                    ? 'bg-[#033367] text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <UserCheck className="h-4 w-4 shrink-0 text-[#ef8423]" />
                    <span className="truncate">Overtime Tim</span>
                  </span>
                  {supervisorPendingCount > 0 && (
                    <span className="font-mono text-[11px] font-bold text-[#fde7c2] tabular-nums">
                      {supervisorPendingCount}
                    </span>
                  )}
                </button>
              )}

              {canViewReimbursementAdmin && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('admin_queue')}
                  className={`flex w-full items-center gap-3 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'admin_queue'
                    ? 'bg-[#033367] text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                >
                  <ClipboardList className="h-4 w-4 shrink-0 text-[#ef8423]" />
                  <span>Daftar Reimbursement</span>
                </button>
              )}

              {canViewHrOvertime && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('overtime_overview')}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'overtime_overview'
                    ? 'bg-[#033367] text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <CalendarClock className="h-4 w-4 shrink-0 text-[#ef8423]" />
                    <span className="truncate">Daftar Overtime</span>
                  </span>
                </button>
              )}

              {canManageSettings && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('admin_settings')}
                  className={`flex w-full items-center gap-3 rounded-md px-3.5 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${activeTab === 'admin_settings'
                    ? 'bg-[#033367] text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                >
                  <Settings className="h-4 w-4 shrink-0 text-[#ef8423]" />
                  <span>Pengaturan & Whitelist</span>
                </button>
              )}
            </nav>
          </div>

          {/* Account Footer in Sidebar */}
          <div className="border-t border-white/10 p-4 space-y-3">
            <div className="px-2 space-y-0.5">
              <p className="truncate text-xs font-semibold text-white">
                {bundle?.currentUserProfile?.fullName ||
                  user.displayName ||
                  user.email}
              </p>
              <p className="truncate text-[11px] text-slate-400">{user.email}</p>
              {bundle?.currentUserProfile &&
                (bundle.currentUserProfile.jobPosition ||
                  bundle.currentUserProfile.branchName) && (
                  <p className="truncate text-[11px] text-slate-300">
                    {[
                      bundle.currentUserProfile.jobPosition,
                      bundle.currentUserProfile.branchName,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              <p className="text-[11px] font-medium text-[#fde7c2] pt-0.5">
                {role === 'admin_2' ? 'Supervisor' : roleDisplayLabel}
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {role === 'super_admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    handleDisconnectScriptUrl();
                  }}
                  title="Ganti URL Web App Kode.gs"
                  className="inline-flex items-center justify-center rounded-md border border-white/15 px-2.5 py-2 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <Unplug className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, primary action on right */}
        <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2.5 sm:gap-6">
          <div className="min-w-0 flex items-center gap-2.5 text-sm">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={isMobileMenuOpen}
              title="Buka menu"
              className="inline-flex md:hidden items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#033367] transition-colors hover:bg-slate-50 shrink-0 whitespace-nowrap"
            >
              <PanelLeftOpen className="h-4 w-4" />
              <span>Menu</span>
            </button>
            <span className="md:hidden truncate font-display text-sm font-bold text-[#0a172e]">
              People Space
            </span>
            {!isSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarVisible(true)}
                aria-label="Buka sidebar"
                aria-expanded={false}
                title="Buka sidebar"
                className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#033367] transition-colors hover:bg-slate-50 shrink-0 whitespace-nowrap"
              >
                <PanelLeftOpen className="h-4 w-4" />
                <span>Menu</span>
              </button>
            )}
            <div className="hidden md:flex items-center gap-2.5 min-w-0">
              {activeTab !== 'admin_queue' && (
                <>
                  <span className="font-semibold text-[#033367] whitespace-nowrap">
                    {roleDisplayLabel}
                  </span>
                  <span className="text-slate-300">/</span>
                </>
              )}
              <h1 className="truncate font-display text-base font-bold text-[#0a172e]">
                {currentBreadcrumb}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => refreshWorkspace(scriptUrl, user)}
              disabled={isLoadingData}
              aria-label="Sinkronkan data"
              title="Sinkronkan data"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#033367] hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoadingData ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Sinkronkan</span>
            </button>

            {canViewPersonalTabs && activeTab === 'employee_history' && (
              <button
                type="button"
                onClick={() => {
                  setFormOpen(true);
                }}
                disabled={isReadOnly}
                title={
                  isReadOnly
                    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
                    : undefined
                }
                className="hidden md:inline-flex items-center gap-1.5 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Ajukan Reimbursement</span>
              </button>
            )}

            {canViewPersonalTabs && activeTab === 'employee_overtime' && (
              <button
                type="button"
                onClick={() => {
                  setOvertimeFormOpen(true);
                }}
                disabled={isReadOnly}
                title={
                  isReadOnly
                    ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
                    : undefined
                }
                className="hidden md:inline-flex items-center gap-1.5 rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Ajukan Overtime</span>
              </button>
            )}
          </div>
        </header>

        {/* Mobile Title & Quick Switcher Tabs */}
        <div className="md:hidden border-b border-slate-200 bg-white px-4 py-3 space-y-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#033367]">
              {roleDisplayLabel}
            </p>
            <h2 className="font-display text-lg font-bold text-[#0a172e] leading-snug">
              {currentBreadcrumb}
            </h2>
          </div>

          {mobileNavOptions.length > 0 && (
            <SegmentedTabs<ActiveTab>
              options={mobileNavOptions}
              value={activeTab}
              onChange={handleSelectTab}
              ariaLabel="Navigasi menu utama"
            />
          )}
        </div>

        {/* Main Viewport */}
        <main
          className={`flex-1 p-4 sm:p-6 ${showMobileBottomCta ? 'pb-24 md:pb-6' : ''
            } max-w-[1440px] w-full mx-auto space-y-4 sm:space-y-5`}
        >
          {isReadOnly && (
            <div
              role="status"
              className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 sm:px-6"
            >
              <div className="mx-auto flex max-w-7xl items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="text-xs leading-relaxed sm:text-sm">
                  <p className="font-semibold">
                    Mode Pemeliharaan — Hanya Lihat (Read-Only)
                  </p>
                  <p className="mt-0.5 text-amber-900">{maintenanceMessage}</p>
                </div>
              </div>
            </div>
          )}

          {toastMessage && (
            <div
              role="status"
              className="rounded-md border border-[#ef8423]/40 bg-[#fde7c2] px-4 py-3 text-xs font-semibold text-[#272422]"
            >
              {toastMessage}
            </div>
          )}

          {dataError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]"
            >
              {dataError}
            </div>
          )}

          {canViewReimbursementAdmin &&
            (!bundle?.config.admin1Email || !bundle?.config.admin2Email) &&
            activeTab !== 'admin_settings' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#fde7c2] px-4 py-3 text-xs text-[#272422]">
                <span>
                  Email <strong>{admin1Name}</strong> dan/atau{' '}
                  <strong>{admin2Name}</strong> belum diisi di konfigurasi. Atur email
                  admin dan daftar karyawan di menu Pengaturan.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('admin_settings')}
                  className="font-bold text-[#033367] hover:underline whitespace-nowrap"
                >
                  Buka Pengaturan
                </button>
              </div>
            )}

          {/* Strictly Role-Separated Views */}
          {activeTab === 'employee_history' && canViewPersonalTabs ? (
            <EmployeeDashboard
              claims={myPersonalClaims}
              isLoading={isLoadingData && !bundle}
              isRefreshing={isLoadingData && Boolean(bundle)}
              isReadOnly={isReadOnly}
              onOpenNewClaim={() => {
                setFormOpen(true);
                setEditingClaim(null);
              }}
              onInspectClaim={(claim) => setInspectingClaim(claim)}
              onEditClaim={(claim) => {
                setEditingClaim(claim);
                setFormOpen(true);
              }}
            />
          ) : activeTab === 'employee_overtime' && canViewPersonalTabs ? (
            <OvertimeDashboard
              mode="employee"
              overtimes={myPersonalOvertimes}
              users={bundle?.users || []}
              currentUserEmail={user.email || ''}
              scriptUrl={scriptUrl}
              hrName={hrOvertimeName}
              soleOvertimeApproverName={admin2Name}
              overtimeUmpJakarta={bundle?.config.overtimeUmpJakarta}
              overtimePayPercent={bundle?.config.overtimePayPercent}
              isLoading={isLoadingData && !bundle}
              isRefreshing={isLoadingData && Boolean(bundle)}
              isReadOnly={isReadOnly}
              onOpenNewOvertime={() => {
                setEditingOvertime(null);
                setOvertimeFormOpen(true);
              }}
              onEditOvertime={(overtime) => {
                setEditingOvertime(overtime);
                setOvertimeFormOpen(true);
              }}
              onInspectOvertime={(ot) => setInspectingOvertime(ot)}
            />
          ) : activeTab === 'employee_profile' &&
            canEditEmployeeProfile &&
            bundle?.currentUserProfile ? (
            <EmployeeProfileView
              profile={bundle.currentUserProfile}
              isSaving={isMutating}
              isReadOnly={isReadOnly}
              onSave={handleSaveEmployeeProfile}
            />
          ) : activeTab === 'supervisor_overtime' && isSupervisor ? (
            <OvertimeDashboard
              mode="supervisor"
              overtimes={supervisorOvertimes}
              users={bundle?.users || []}
              currentUserEmail={user.email || ''}
              scriptUrl={scriptUrl}
              hrName={hrOvertimeName}
              isSoleOvertimeApprover={isSoleOvertimeApprover}
              soleOvertimeApproverName={admin2Name}
              overtimeUmpJakarta={bundle?.config.overtimeUmpJakarta}
              overtimePayPercent={bundle?.config.overtimePayPercent}
              isLoading={isLoadingData && !bundle}
              isRefreshing={isLoadingData && Boolean(bundle)}
              isReadOnly={isReadOnly}
              onInspectOvertime={(ot) => setInspectingOvertime(ot)}
              onBulkOvertimeDecision={handleBulkOvertimeDecision}
              onAdjustApprovedOvertimes={handleAdjustApprovedOvertimes}
            />
          ) : activeTab === 'overtime_overview' && canViewHrOvertime ? (
            <OvertimeDashboard
              mode="hr"
              overtimes={bundle?.overtimes || []}
              users={bundle?.users || []}
              currentUserEmail={user.email || ''}
              scriptUrl={scriptUrl}
              hrName={hrOvertimeName}
              overtimeUmpJakarta={bundle?.config.overtimeUmpJakarta}
              overtimePayPercent={bundle?.config.overtimePayPercent}
              isLoading={isLoadingData && !bundle}
              isRefreshing={isLoadingData && Boolean(bundle)}
              isReadOnly={isReadOnly}
              onInspectOvertime={(ot) => setInspectingOvertime(ot)}
            />
          ) : activeTab === 'admin_settings' && canManageSettings && bundle ? (
            <AdminSettingsView
              config={bundle.config}
              users={bundle.users}
              currentRole={role}
              scriptUrl={scriptUrl}
              isSaving={isMutating}
              isReadOnly={isReadOnly}
              onSaveConfig={handleSaveConfig}
              onSaveUsers={handleSaveUsers}
            />
          ) : canViewReimbursementAdmin ? (
            <AdminDashboard
              claims={bundle?.claims || []}
              users={bundle?.users || []}
              scriptUrl={scriptUrl}
              role={role}
              isLoading={isLoadingData && !bundle}
              isRefreshing={isLoadingData && Boolean(bundle)}
              onInspectClaim={(claim) => setInspectingClaim(claim)}
            />
          ) : (
            <OvertimeDashboard
              mode={canViewHrOvertime ? 'hr' : 'employee'}
              overtimes={bundle?.overtimes || []}
              users={bundle?.users || []}
              currentUserEmail={user.email || ''}
              scriptUrl={scriptUrl}
              hrName={hrOvertimeName}
              overtimeUmpJakarta={bundle?.config.overtimeUmpJakarta}
              overtimePayPercent={bundle?.config.overtimePayPercent}
              isLoading={isLoadingData && !bundle}
              isRefreshing={isLoadingData && Boolean(bundle)}
              isReadOnly={isReadOnly}
              onOpenNewOvertime={
                role === 'hr' ? undefined : () => setOvertimeFormOpen(true)
              }
              onInspectOvertime={(ot) => setInspectingOvertime(ot)}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Action Bar for Employee Submissions */}
      {showMobileBottomCta && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur px-4 py-3 shadow-[0_-4px_12px_rgba(10,23,46,0.08)] md:hidden">
          {activeTab === 'employee_history' ? (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              disabled={isReadOnly}
              title={
                isReadOnly
                  ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
                  : undefined
              }
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#ef8423] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#d97318] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Ajukan Reimbursement</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setOvertimeFormOpen(true)}
              disabled={isReadOnly}
              title={
                isReadOnly
                  ? 'Dinonaktifkan sementara selama pemeliharaan sistem'
                  : undefined
              }
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#ef8423] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#d97318] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Ajukan Overtime</span>
            </button>
          )}
        </div>
      )}

      {/* Employee Claim Submission Modal */}
      {canViewPersonalTabs && (
        <ClaimFormModal
          open={formOpen}
          editingClaim={editingClaim}
          currentUserProfile={bundle?.currentUserProfile || null}
          isSubmitting={isMutating}
          isReadOnly={isReadOnly}
          onClose={() => {
            setFormOpen(false);
            setEditingClaim(null);
          }}
          onSubmit={handleSubmitClaim}
        />
      )}

      {/* Employee Overtime Submission Modal */}
      {canViewPersonalTabs && (
        <OvertimeFormModal
          open={overtimeFormOpen}
          currentUserProfile={bundle?.currentUserProfile || null}
          editingOvertime={editingOvertime}
          hasOvertimeApprover={Boolean(bundle?.hasOvertimeApprover)}
          isSubmitting={isMutating}
          isReadOnly={isReadOnly}
          onClose={() => {
            setOvertimeFormOpen(false);
            setEditingOvertime(null);
          }}
          onSubmit={handleSubmitOvertime}
        />
      )}

      {/* Claim Detail & Receipt Preview Modal */}
      <ClaimDetailModal
        claim={inspectingClaim}
        employeeProfile={
          inspectingClaim
            ? bundle?.users.find(
              (u) =>
                u.email.toLowerCase() ===
                inspectingClaim.employeeEmail.toLowerCase()
            ) || null
            : null
        }
        scriptUrl={scriptUrl}
        role={role}
        admin1Name={admin1Name}
        admin2Name={admin2Name}
        isUpdating={isMutating}
        isReadOnly={isReadOnly}
        onClose={() => setInspectingClaim(null)}
        onAdminDecision={handleAdminDecision}
      />

      {/* Overtime Detail & Evidence Preview Modal */}
      {!isFinanceOnly && (
        <OvertimeDetailModal
          overtime={inspectingOvertime}
          employeeProfile={
            inspectingOvertime
              ? bundle?.users.find(
                (u) =>
                  u.email.toLowerCase() ===
                  inspectingOvertime.employeeEmail.toLowerCase()
              ) || null
              : null
          }
          supervisorName={
            inspectingOvertime?.supervisorEmail
              ? bundle?.users.find(
                (u) =>
                  u.email.toLowerCase() ===
                  inspectingOvertime.supervisorEmail.toLowerCase()
              )?.fullName || inspectingOvertime.supervisorEmail
              : admin2Name
          }
          currentUserEmail={user.email || ''}
          scriptUrl={scriptUrl}
          role={role}
          hrName={hrOvertimeName}
          overtimeUmpJakarta={bundle?.config.overtimeUmpJakarta}
          overtimePayPercent={bundle?.config.overtimePayPercent}
          isUpdating={isMutating}
          isReadOnly={isReadOnly}
          onClose={() => setInspectingOvertime(null)}
          onOvertimeDecision={handleOvertimeDecision}
          onAdjustApprovedOvertime={handleAdjustApprovedOvertime}
        />
      )}
    </div>
  );
}
