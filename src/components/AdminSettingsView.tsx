import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Search,
  Share2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { parseDriveFolderId } from '../services/googleWorkspace';
import {
  BRANCH_OPTIONS,
  JOB_LEVEL_OPTIONS,
  JOB_POSITION_OPTIONS,
  ORGANIZATION_OPTIONS,
} from '../constants/hrOptions';
import {
  AppConfig,
  ResolvedSessionRole,
  UserRole,
  WhitelistUser,
} from '../types/reimbursement';
import { buildAppsScriptCode } from '../utils/appsScriptTemplate';
import { computeOvertimeHourlyRate, formatRupiah } from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';
import { PaginationBar } from './PaginationBar';
import { SearchableSelect } from './SearchableSelect';
import { SegmentedTabs } from './SegmentedTabs';

interface AdminSettingsViewProps {
  config: AppConfig;
  users: WhitelistUser[];
  currentRole?: ResolvedSessionRole;
  scriptUrl: string;
  isSaving: boolean;
  onSaveConfig: (nextConfig: AppConfig) => Promise<void>;
  onSaveUsers: (nextUsers: WhitelistUser[]) => Promise<void>;
}

export const AdminSettingsView: React.FC<AdminSettingsViewProps> = ({
  config,
  users,
  currentRole = 'setup_owner',
  scriptUrl,
  isSaving,
  onSaveConfig,
  onSaveUsers,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<
    'whitelist' | 'config' | 'appscript'
  >('whitelist');

  const canEditSuperAdmin =
    currentRole === 'super_admin' || currentRole === 'setup_owner';

  // Config form state
  const [superAdminEmail, setSuperAdminEmail] = useState(
    config.superAdminEmail || 'reimbursement.wmpeeps@gmail.com'
  );
  const [admin1Name, setAdmin1Name] = useState(
    config.admin1Name || 'Tim Finance'
  );
  const [admin1Email, setAdmin1Email] = useState(config.admin1Email || '');
  const [admin2Name, setAdmin2Name] = useState(config.admin2Name || 'Mba Mia');
  const [admin2Email, setAdmin2Email] = useState(config.admin2Email || '');
  const [hrOvertimeName, setHrOvertimeName] = useState(
    config.hrOvertimeName || 'HR Overtime'
  );
  const [hrOvertimeEmail, setHrOvertimeEmail] = useState(
    config.hrOvertimeEmail || ''
  );
  const [driveFolderId, setDriveFolderId] = useState(config.driveFolderId || '');
  const [overtimeDriveFolderId, setOvertimeDriveFolderId] = useState(
    config.overtimeDriveFolderId || ''
  );
  const [appsScriptUrl, setAppsScriptUrl] = useState(config.appsScriptUrl || '');
  const [overtimeUmpJakarta, setOvertimeUmpJakarta] = useState(
    String(config.overtimeUmpJakarta ?? 5729876)
  );
  const [overtimePayPercent, setOvertimePayPercent] = useState(
    String(config.overtimePayPercent ?? 70)
  );

  // Single user add state matching HR columns
  const [newFullName, setNewFullName] = useState('');
  const [newOrganization, setNewOrganization] = useState('');
  const [newJobPosition, setNewJobPosition] = useState('');
  const [newJobLevel, setNewJobLevel] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('karyawan');
  const [newSupervisorEmail, setNewSupervisorEmail] = useState('');

  // Bulk import state
  const [bulkText, setBulkText] = useState('');
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);
  const [userDrafts, setUserDrafts] = useState<WhitelistUser[]>(users);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(10);

  useEffect(() => {
    setSuperAdminEmail(
      config.superAdminEmail || 'reimbursement.wmpeeps@gmail.com'
    );
    setAdmin1Name(config.admin1Name || 'Tim Finance');
    setAdmin1Email(config.admin1Email || '');
    setAdmin2Name(config.admin2Name || 'Mba Mia');
    setAdmin2Email(config.admin2Email || '');
    setHrOvertimeName(config.hrOvertimeName || 'HR Overtime');
    setHrOvertimeEmail(config.hrOvertimeEmail || '');
    setDriveFolderId(config.driveFolderId || '');
    setOvertimeDriveFolderId(config.overtimeDriveFolderId || '');
    setAppsScriptUrl(config.appsScriptUrl || '');
    setOvertimeUmpJakarta(String(config.overtimeUmpJakarta ?? 5729876));
    setOvertimePayPercent(String(config.overtimePayPercent ?? 70));
  }, [config]);

  useEffect(() => {
    setUserDrafts(users);
  }, [users]);

  useEffect(() => {
    if (!canEditSuperAdmin && activeSubTab === 'appscript') {
      setActiveSubTab('whitelist');
    }
  }, [canEditSuperAdmin, activeSubTab]);

  const [confirmAction, setConfirmAction] = useState<
    null | { type: 'save_config' } | { type: 'save_users' }
  >(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const appsScriptCode = useMemo(() => buildAppsScriptCode(), []);

  const shareableAppUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.delete('sheetId');
    url.searchParams.set('scriptUrl', scriptUrl);
    return url.toString();
  }, [scriptUrl]);

  const supervisorSelectOptions = useMemo(
    () =>
      userDrafts
        .filter((u) => u.active)
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .map((u) => ({
          value: u.email.toLowerCase(),
          label: `${u.fullName} (${u.email})`,
        })),
    [userDrafts]
  );

  const handleAddSingleUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) return;
    const cleanSupervisor = newSupervisorEmail.trim().toLowerCase();

    const filtered = userDrafts.filter((u) => u.email.toLowerCase() !== cleanEmail);
    const next: WhitelistUser[] = [
      ...filtered,
      {
        fullName: newFullName.trim() || cleanEmail.split('@')[0],
        organization: newOrganization.trim(),
        jobPosition: newJobPosition.trim(),
        jobLevel: newJobLevel.trim(),
        email: cleanEmail,
        branchName: newBranchName.trim(),
        role: newRole,
        active: true,
        supervisorEmail: cleanSupervisor === cleanEmail ? '' : cleanSupervisor,
      },
    ];
    setUserDrafts(next);
    setNewFullName('');
    setNewOrganization('');
    setNewJobPosition('');
    setNewJobLevel('');
    setNewEmail('');
    setNewBranchName('');
    setNewRole('karyawan');
    setNewSupervisorEmail('');
  };

  const handleBulkImport = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const existingMap = new Map<string, WhitelistUser>(
      userDrafts.map((u) => [u.email.toLowerCase(), u])
    );

    const parseBulkRole = (raw?: string): UserRole | null => {
      const val = (raw || '').trim().toLowerCase();
      if (
        val === 'karyawan' ||
        val === 'admin_1' ||
        val === 'admin_2' ||
        val === 'hr_overtime'
      ) {
        return val;
      }
      return null;
    };

    let importedCount = 0;

    for (const line of lines) {
      // Detect tab-separated paste from Google Sheets / Excel, or CSV
      const delimiter = line.includes('\t') ? '\t' : ',';
      const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));

      // Skip header row if pasted with HR column titles
      const joinedLower = cols.join(' ').toLowerCase();
      if (
        joinedLower.includes('full name') &&
        joinedLower.includes('email')
      ) {
        continue;
      }

      if (cols.length >= 5 && cols[4].includes('@')) {
        // 6-column HR format + optional Role | Active | Supervisor Email
        const email = cols[4].toLowerCase();
        const prev = existingMap.get(email);
        const parsedRole = parseBulkRole(cols[6]);
        const rawActive = (cols[7] || '').trim().toLowerCase();
        const parsedActive =
          rawActive === 'false' || rawActive === '0' || rawActive === 'nonaktif'
            ? false
            : rawActive === 'true' || rawActive === '1' || rawActive === 'aktif'
            ? true
            : prev?.active ?? true;
        const parsedSupervisor = (cols[8] || '').trim().toLowerCase();

        existingMap.set(email, {
          fullName: cols[0] || prev?.fullName || email.split('@')[0],
          organization: cols[1] || prev?.organization || '',
          jobPosition: cols[2] || prev?.jobPosition || '',
          jobLevel: cols[3] || prev?.jobLevel || '',
          email,
          branchName: cols[5] || prev?.branchName || '',
          role: parsedRole || prev?.role || 'karyawan',
          active: parsedActive,
          supervisorEmail:
            parsedSupervisor && parsedSupervisor !== email
              ? parsedSupervisor
              : prev?.supervisorEmail || '',
        });
        importedCount++;
      } else {
        // Fallback: extract any email addresses on the line
        const emailMatches = line.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
        for (const rawEmail of emailMatches) {
          const email = rawEmail.toLowerCase();
          if (!existingMap.has(email)) {
            existingMap.set(email, {
              fullName: email.split('@')[0],
              organization: '',
              jobPosition: '',
              jobLevel: '',
              email,
              branchName: '',
              role: 'karyawan',
              active: true,
              supervisorEmail: '',
            });
            importedCount++;
          }
        }
      }
    }

    setUserDrafts(Array.from(existingMap.values()));
    setBulkText('');
    setBulkSummary(
      importedCount > 0
        ? `${importedCount} data karyawan ditambahkan ke draft. Klik "Simpan Perubahan ke Sheet" untuk menyimpan.`
        : 'Tidak ditemukan baris dengan format email yang valid.'
    );
  };

  const handleToggleActive = (email: string) => {
    setUserDrafts((prev) =>
      prev.map((u) => (u.email === email ? { ...u, active: !u.active } : u))
    );
  };

  const handleUpdateUserRole = (email: string, nextRole: UserRole) => {
    setUserDrafts((prev) =>
      prev.map((u) => (u.email === email ? { ...u, role: nextRole } : u))
    );
  };

  const handleUpdateUserSupervisor = (
    email: string,
    nextSupervisorEmail: string
  ) => {
    const cleanSup = nextSupervisorEmail.trim().toLowerCase();
    setUserDrafts((prev) =>
      prev.map((u) =>
        u.email === email
          ? {
              ...u,
              supervisorEmail: cleanSup === email.toLowerCase() ? '' : cleanSup,
            }
          : u
      )
    );
  };

  const handleRemoveDraftUser = (email: string) => {
    setUserDrafts((prev) => prev.filter((u) => u.email !== email));
  };

  const handleConfirmExecute = async () => {
    if (!confirmAction) return;
    const actionType = confirmAction.type;
    setConfirmAction(null);

    if (actionType === 'save_config') {
      await onSaveConfig({
        ...config,
        superAdminEmail: canEditSuperAdmin
          ? superAdminEmail.trim().toLowerCase() ||
            config.superAdminEmail ||
            'reimbursement.wmpeeps@gmail.com'
          : config.superAdminEmail,
        admin1Name: admin1Name.trim() || 'Tim Finance',
        admin1Email: admin1Email.trim().toLowerCase(),
        admin2Name: admin2Name.trim() || 'Mba Mia',
        admin2Email: admin2Email.trim().toLowerCase(),
        hrOvertimeName: hrOvertimeName.trim() || 'HR Overtime',
        hrOvertimeEmail: hrOvertimeEmail.trim().toLowerCase(),
        driveFolderId: parseDriveFolderId(driveFolderId),
        overtimeDriveFolderId: parseDriveFolderId(overtimeDriveFolderId),
        appsScriptUrl: appsScriptUrl.trim(),
        overtimeUmpJakarta: Number(overtimeUmpJakarta) || 5729876,
        overtimePayPercent: Number.isFinite(Number(overtimePayPercent))
          ? Math.max(0, Number(overtimePayPercent))
          : 70,
      });
    } else if (actionType === 'save_users') {
      await onSaveUsers(userDrafts);
      setBulkSummary(null);
    }
  };

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(appsScriptCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadCode = () => {
    const blob = new Blob([appsScriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Kode.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyShareLink = async () => {
    await navigator.clipboard.writeText(shareableAppUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const hasUnsavedUserChanges =
    JSON.stringify(userDrafts) !== JSON.stringify(users);

  const filteredUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    if (!q) return userDrafts;
    return userDrafts.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.organization.toLowerCase().includes(q) ||
        u.jobPosition.toLowerCase().includes(q) ||
        u.jobLevel.toLowerCase().includes(q) ||
        u.branchName.toLowerCase().includes(q) ||
        (u.supervisorEmail || '').toLowerCase().includes(q)
    );
  }, [userDrafts, userSearchQuery]);

  useEffect(() => {
    setUserPage(1);
  }, [userSearchQuery, userPageSize]);

  const userTotalPages = Math.max(
    1,
    Math.ceil(filteredUsers.length / userPageSize)
  );
  const safeUserPage = Math.min(userPage, userTotalPages);
  const paginatedUsers = useMemo(() => {
    const start = (safeUserPage - 1) * userPageSize;
    return filteredUsers.slice(start, start + userPageSize);
  }, [filteredUsers, safeUserPage, userPageSize]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 pb-4">
        <SegmentedTabs<'whitelist' | 'config' | 'appscript'>
          options={[
            {
              value: 'whitelist',
              label: `Data Karyawan & Whitelist (${userDrafts.length})`,
            },
            { value: 'config', label: 'Konfigurasi Admin & Drive' },
            ...(canEditSuperAdmin
              ? [
                  {
                    value: 'appscript' as const,
                    label: 'Backend Apps Script (Kode.gs)',
                  },
                ]
              : []),
          ]}
          value={activeSubTab}
          onChange={setActiveSubTab}
          ariaLabel="Sub-menu pengaturan"
          size="md"
        />

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#033367] hover:bg-slate-50 whitespace-nowrap"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
            ) : (
              <Share2 className="h-3.5 w-3.5" />
            )}
            <span>{copiedLink ? 'Tautan Disalin' : 'Salin Link Undangan'}</span>
          </button>
          <a
            href={`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#272422] hover:bg-slate-50 whitespace-nowrap"
          >
            <span>Buka Spreadsheet</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Tab 1: Whitelist Karyawan (HR Columns) */}
      {activeSubTab === 'whitelist' && (
        <div className="space-y-5 sm:space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
            {/* Single Add */}
            <form
              onSubmit={handleAddSingleUser}
              className="lg:col-span-6 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-[#0a172e]">
                <UserPlus className="h-4 w-4 text-[#ef8423]" />
                <h3 className="text-sm font-bold">Tambah Karyawan / Admin</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="Budi Santoso"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="budi@perusahaan.com"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="select-organization"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Organization
                  </label>
                  <SearchableSelect
                    id="select-organization"
                    value={newOrganization}
                    onChange={setNewOrganization}
                    options={ORGANIZATION_OPTIONS}
                    placeholder="Pilih Organization..."
                    searchPlaceholder="Cari organization..."
                  />
                </div>
                <div>
                  <label
                    htmlFor="select-job-position"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Job Position
                  </label>
                  <SearchableSelect
                    id="select-job-position"
                    value={newJobPosition}
                    onChange={setNewJobPosition}
                    options={JOB_POSITION_OPTIONS}
                    placeholder="Pilih Job Position..."
                    searchPlaceholder="Cari job position..."
                  />
                </div>
                <div>
                  <label
                    htmlFor="select-job-level"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Job Level
                  </label>
                  <SearchableSelect
                    id="select-job-level"
                    value={newJobLevel}
                    onChange={setNewJobLevel}
                    options={JOB_LEVEL_OPTIONS}
                    placeholder="Pilih Job Level..."
                    searchPlaceholder="Cari job level..."
                  />
                </div>
                <div>
                  <label
                    htmlFor="select-branch-name"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Branch Name
                  </label>
                  <SearchableSelect
                    id="select-branch-name"
                    value={newBranchName}
                    onChange={setNewBranchName}
                    options={BRANCH_OPTIONS}
                    placeholder="Pilih Branch Name..."
                    searchPlaceholder="Cari cabang..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Role Aplikasi
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
                  >
                    <option value="karyawan">Karyawan</option>
                    <option value="admin_1">
                      Finance ({admin1Name}) · Khusus Reimbursement
                    </option>
                    <option value="admin_2">
                      Admin HRGA ({admin2Name}) · Approver Reimbursement & Overtime
                    </option>
                    <option value="hr_overtime">
                      HR Overtime ({hrOvertimeName})
                    </option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="select-supervisor-email"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Atasan Langsung (Opsional — untuk Overtime)
                  </label>
                  <SearchableSelect
                    id="select-supervisor-email"
                    value={newSupervisorEmail}
                    onChange={setNewSupervisorEmail}
                    options={supervisorSelectOptions.filter(
                      (o) => o.value !== newEmail.trim().toLowerCase()
                    )}
                    placeholder="Pilih atasan langsung..."
                    searchPlaceholder="Cari nama atau email atasan..."
                    emptyText="Tambahkan akun atasan terlebih dahulu."
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#033367] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a172e]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah ke Daftar</span>
              </button>
            </form>

            {/* Bulk Paste directly from HR Spreadsheet */}
            <div className="lg:col-span-6 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0a172e]">
                    Impor Massal dari Spreadsheet HR
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Salin & tempel langsung baris tabel HR (6 kolom:{' '}
                    <span className="font-mono text-[#033367]">
                      Full Name | Organization | Job Position | Job Level | Email | Branch Name
                    </span>
                    ) dari Excel atau Google Sheets. Anda juga bisa menempel langsung di
                    tab <span className="font-mono">Users</span> Spreadsheet.
                  </p>
                </div>
                <textarea
                  rows={7}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'Full Name\tOrganization\tJob Position\tJob Level\tEmail\tBranch Name\nBudi Santoso\tFinance\tStaff\tJunior\tbudi@perusahaan.com\tJakarta'}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-[#ef8423] focus:outline-none"
                />
                {bulkSummary && (
                  <p className="text-xs font-medium text-[#033367]">{bulkSummary}</p>
                )}
              </div>
              <div>
                <button
                  type="button"
                  onClick={handleBulkImport}
                  disabled={!bulkText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#033367] bg-white px-4 py-2 text-xs font-semibold text-[#033367] hover:bg-slate-50 disabled:opacity-50"
                >
                  <span>Proses & Masukkan ke Draft</span>
                </button>
              </div>
            </div>
          </div>

          {/* Whitelist Table + Save Bar */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 px-4 sm:px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-[#0a172e]">
                  Data Karyawan Terdaftar (Tab Users)
                </h3>
                <p className="text-xs text-slate-500">
                  Hanya email aktif yang diizinkan masuk. Setiap karyawan hanya dapat
                  melihat riwayat miliknya sendiri.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    placeholder="Cari nama, email, cabang..."
                    className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'save_users' })}
                  disabled={isSaving || !hasUnsavedUserChanges}
                  className="rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318] disabled:opacity-50 whitespace-nowrap"
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : hasUnsavedUserChanges
                    ? 'Simpan Perubahan ke Sheet'
                    : 'Tersinkron dengan Sheet'}
                </button>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">
                {userDrafts.length === 0
                  ? 'Belum ada data karyawan. Tempel data HR di atas atau langsung ke tab Users di Google Spreadsheet.'
                  : 'Tidak ada data karyawan yang cocok dengan kata kunci pencarian.'}
              </div>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-200">
                  {paginatedUsers.map((u) => {
                    const hrMeta = [
                      u.organization,
                      u.jobPosition,
                      u.jobLevel,
                      u.branchName,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div key={u.email} className="p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0a172e]">
                              {u.fullName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 break-all">
                              {u.email}
                            </p>
                            {hrMeta && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {hrMeta}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u.email)}
                            className={`shrink-0 rounded border px-2 py-1 text-[11px] font-semibold ${
                              u.active
                                ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            {u.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Atasan (Overtime)
                            </label>
                            <select
                              value={(u.supervisorEmail || '').toLowerCase()}
                              onChange={(e) =>
                                handleUpdateUserSupervisor(
                                  u.email,
                                  e.target.value
                                )
                              }
                              aria-label={`Atasan langsung untuk ${u.fullName}`}
                              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                            >
                              <option value="">— Tanpa Atasan —</option>
                              {supervisorSelectOptions
                                .filter(
                                  (opt) => opt.value !== u.email.toLowerCase()
                                )
                                .map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Role Aplikasi
                            </label>
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleUpdateUserRole(
                                  u.email,
                                  e.target.value as UserRole
                                )
                              }
                              aria-label={`Role aplikasi untuk ${u.fullName}`}
                              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#033367] focus:border-[#ef8423] focus:outline-none"
                            >
                              <option value="karyawan">Karyawan</option>
                              <option value="admin_1">
                                Finance ({admin1Name}) · Khusus Reimbursement
                              </option>
                              <option value="admin_2">
                                Admin HRGA ({admin2Name}) · Approver Reimbursement & Overtime
                              </option>
                              <option value="hr_overtime">
                                HR Overtime ({hrOvertimeName})
                              </option>
                            </select>
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => handleRemoveDraftUser(u.email)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626] hover:underline"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus dari Daftar</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop & Tablet Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="px-5 py-3 whitespace-nowrap">Full Name</th>
                        <th className="px-4 py-3 whitespace-nowrap">Organization</th>
                        <th className="px-4 py-3 whitespace-nowrap">Job Position</th>
                        <th className="px-4 py-3 whitespace-nowrap">Job Level</th>
                        <th className="px-4 py-3 whitespace-nowrap">Email</th>
                        <th className="px-4 py-3 whitespace-nowrap">Branch Name</th>
                        <th className="px-4 py-3 whitespace-nowrap">Atasan (Overtime)</th>
                        <th className="px-4 py-3 whitespace-nowrap">Role</th>
                        <th className="px-4 py-3 whitespace-nowrap">Status</th>
                        <th className="px-5 py-3 text-right whitespace-nowrap">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {paginatedUsers.map((u) => (
                        <tr key={u.email} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3 font-semibold text-[#0a172e] whitespace-nowrap">
                            {u.fullName}
                          </td>
                          <td className="px-4 py-3 text-[#272422] whitespace-nowrap">
                            {u.organization || '—'}
                          </td>
                          <td className="px-4 py-3 text-[#272422] whitespace-nowrap">
                            {u.jobPosition || '—'}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {u.jobLevel || '—'}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#0a172e] whitespace-nowrap">
                            {u.email}
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            {u.branchName || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              value={(u.supervisorEmail || '').toLowerCase()}
                              onChange={(e) =>
                                handleUpdateUserSupervisor(u.email, e.target.value)
                              }
                              aria-label={`Atasan langsung untuk ${u.fullName}`}
                              className="max-w-[200px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-[#272422] focus:border-[#ef8423] focus:outline-none"
                            >
                              <option value="">— Tanpa Atasan —</option>
                              {supervisorSelectOptions
                                .filter(
                                  (opt) => opt.value !== u.email.toLowerCase()
                                )
                                .map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleUpdateUserRole(
                                  u.email,
                                  e.target.value as UserRole
                                )
                              }
                              aria-label={`Role aplikasi untuk ${u.fullName}`}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#033367] focus:border-[#ef8423] focus:outline-none"
                            >
                              <option value="karyawan">Karyawan</option>
                              <option value="admin_1">
                                Finance ({admin1Name}) · Khusus Reimbursement
                              </option>
                              <option value="admin_2">
                                Admin HRGA ({admin2Name}) · Approver Reimbursement & Overtime
                              </option>
                              <option value="hr_overtime">
                                HR Overtime ({hrOvertimeName})
                              </option>
                            </select>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u.email)}
                              className={`text-xs font-semibold hover:underline ${
                                u.active ? 'text-[#16A34A]' : 'text-slate-400'
                              }`}
                            >
                              {u.active ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>
                          <td className="px-5 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleRemoveDraftUser(u.email)}
                              className="inline-flex items-center gap-1 text-[#DC2626] hover:underline"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {filteredUsers.length > 0 && (
              <PaginationBar
                totalItems={filteredUsers.length}
                currentPage={safeUserPage}
                pageSize={userPageSize}
                onPageChange={setUserPage}
                onPageSizeChange={setUserPageSize}
              />
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Admin & Spreadsheet Config */}
      {activeSubTab === 'config' && (
        <div className="max-w-3xl rounded-lg border border-slate-200 bg-white p-4 sm:p-6 space-y-6">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#0a172e]">
              Penetapan Finance, Admin 2 & Google Drive
            </h3>
            <p className="text-xs text-slate-500">
              <span className="font-mono">Finance (status_admin_1)</span> hanya memiliki akses persetujuan akhir Reimbursement dan ditutup akses Overtime-nya.{' '}
              <span className="font-mono">Admin 2 (status_admin_2)</span> dapat meninjau Reimbursement secara opsional (bukan keputusan akhir) dan menjadi satu-satunya approver Overtime seluruh anak magang.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                Nama Finance
              </label>
              <input
                type="text"
                value={admin1Name}
                onChange={(e) => setAdmin1Name(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                Email Google Finance (status_admin_1 · Khusus Reimbursement)
              </label>
              <input
                type="email"
                value={admin1Email}
                onChange={(e) => setAdmin1Email(e.target.value)}
                placeholder="finance@perusahaan.com"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                Nama Admin 2 (Atasan Magang)
              </label>
              <input
                type="text"
                value={admin2Name}
                onChange={(e) => setAdmin2Name(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                Email Google Admin HRGA (Pemeriksaan Reimbursement & Approver Overtime)
              </label>
              <input
                type="email"
                value={admin2Email}
                onChange={(e) => setAdmin2Email(e.target.value)}
                placeholder="mia@perusahaan.com"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                Nama HR Overtime (Opsional — Pemantau)
              </label>
              <input
                type="text"
                value={hrOvertimeName}
                onChange={(e) => setHrOvertimeName(e.target.value)}
                placeholder="HR Overtime"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                Email Google HR Overtime (Opsional)
              </label>
              <input
                type="email"
                value={hrOvertimeEmail}
                onChange={(e) => setHrOvertimeEmail(e.target.value)}
                placeholder="hr@perusahaan.com"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-200 pt-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-[#0a172e]">
                  Email Google Super Admin (Pemantau Penuh & Pengelola Sistem)
                </label>
                {!canEditSuperAdmin && (
                  <span className="text-[11px] font-medium text-slate-500">
                    Terkunci · Hanya Super Admin
                  </span>
                )}
              </div>
              <input
                type="email"
                value={superAdminEmail}
                onChange={(e) => setSuperAdminEmail(e.target.value)}
                disabled={!canEditSuperAdmin}
                placeholder="reimbursement.wmpeeps@gmail.com"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-[#ef8423] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              />
              <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                {canEditSuperAdmin
                  ? 'Email ini selalu memperoleh akses Super Admin (prioritas tertinggi di atas tab Users) untuk memantau seluruh klaim, overtime, dan pengaturan tanpa memutus persetujuan operasional.'
                  : 'Hanya akun Super Admin aktif yang dapat mengubah atau memindahkan email Super Admin.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                ID / URL Folder Google Drive Bukti Reimbursement
              </label>
              <input
                type="text"
                value={driveFolderId}
                onChange={(e) => setDriveFolderId(e.target.value)}
                placeholder="Folder ID Google Drive"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                ID / URL Folder Google Drive Bukti Overtime (Opsional)
              </label>
              <input
                type="text"
                value={overtimeDriveFolderId}
                onChange={(e) => setOvertimeDriveFolderId(e.target.value)}
                placeholder="Kosongkan untuk pakai folder Drive utama"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                URL Web App Google Apps Script (Opsional)
              </label>
              <input
                type="url"
                value={appsScriptUrl}
                onChange={(e) => setAppsScriptUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-[#ef8423] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-[#0a172e] mb-1">
                  Basis Gaji / UMP Jakarta (IDR)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={overtimeUmpJakarta}
                  onChange={(e) => setOvertimeUmpJakarta(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs tabular-nums focus:border-[#ef8423] focus:outline-none"
                />
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-col justify-center">
                <span className="text-[11px] font-medium text-slate-500">
                  Tarif Overtime per Jam (Gaji ÷ 173)
                </span>
                <span className="mt-0.5 font-mono text-sm font-bold text-[#033367] tabular-nums">
                  {formatRupiah(
                    Math.round(
                      computeOvertimeHourlyRate(Number(overtimeUmpJakarta))
                    )
                  )}{' '}
                  / jam
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  Rumus: (Gaji ÷ 173) × Total Durasi Disetujui
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-md bg-[#fde7c2] px-4 py-3 text-xs text-[#272422] leading-relaxed">
            Karyawan <strong>tidak perlu</strong> diberi akses buka file Google
            Spreadsheet maupun Folder Drive—seluruh akses dan isolasi data dijaga oleh{' '}
            <span className="font-mono">Kode.gs</span>. Pastikan juga OAuth Consent
            Screen project di Google Cloud Console sudah diklik{' '}
            <strong>Publish App</strong> agar seluruh akun Gmail karyawan dapat masuk.
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConfirmAction({ type: 'save_config' })}
              disabled={isSaving}
              className="w-full sm:w-auto rounded-md bg-[#ef8423] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#d97318] disabled:opacity-60"
            >
              {isSaving ? 'Menyimpan...' : 'Simpan Konfigurasi ke Sheet'}
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Apps Script Kode.gs (hanya Super Admin) */}
      {canEditSuperAdmin && activeSubTab === 'appscript' && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4 border-b border-slate-200 px-4 sm:px-5 py-4">
            <div className="flex items-start sm:items-center gap-2.5">
              <Code2 className="h-5 w-5 shrink-0 text-[#033367] mt-0.5 sm:mt-0" />
              <div>
                <h3 className="text-sm font-bold text-[#0a172e]">
                  Backend Google Apps Script (Kode.gs)
                </h3>
                <p className="text-xs text-slate-500">
                  Verifikasi token Google, pembacaan 6 kolom HR di tab Users, isolasi
                  riwayat per karyawan, notifikasi email ke {admin1Name} & {admin2Name}.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#033367] hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedCode ? 'Kode Disalin' : 'Salin Kode.gs'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCode}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#033367] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0a172e] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh Kode.gs</span>
              </button>
            </div>
          </div>

          <div className="bg-[#0a172e] p-3.5 sm:p-5 overflow-x-auto">
            <pre className="font-mono text-[11px] sm:text-xs leading-relaxed text-slate-100">
              <code>{appsScriptCode}</code>
            </pre>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmAction !== null}
        title={
          confirmAction?.type === 'save_config'
            ? 'Konfirmasi Simpan Konfigurasi'
            : 'Konfirmasi Perbarui Data Karyawan'
        }
        description={
          confirmAction?.type === 'save_config'
            ? 'Perubahan email Finance, Admin 2, dan ID Folder Drive akan ditulis ke tab Config di Google Spreadsheet.'
            : `Sebanyak ${userDrafts.length} data karyawan akan disimpan ke tab Users di Google Spreadsheet.`
        }
        details={
          confirmAction?.type === 'save_config'
            ? [
                ...(canEditSuperAdmin
                  ? [
                      {
                        label: 'Super Admin',
                        value: superAdminEmail || 'reimbursement.wmpeeps@gmail.com',
                      },
                    ]
                  : []),
                { label: `Finance (${admin1Name})`, value: admin1Email || '(kosong)' },
                { label: `Admin 2 (${admin2Name})`, value: admin2Email || '(kosong)' },
                {
                  label: `HR Overtime (${hrOvertimeName})`,
                  value: hrOvertimeEmail || '(opsional — kosong jika hanya Admin 2)',
                },
              ]
            : [{ label: 'Total Karyawan Terdaftar', value: `${userDrafts.length} akun` }]
        }
        confirmLabel="Ya, Simpan ke Spreadsheet"
        isLoading={isSaving}
        onConfirm={handleConfirmExecute}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
