import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Building2,
  Mail,
  Briefcase,
  CheckCircle2,
  SlidersHorizontal,
  RefreshCw,
  Pencil,
  Power,
  Lock,
  Eye,
  EyeOff,
  Calendar,
  AlertCircle,
  Loader2,
  Shield,
  X,
} from 'lucide-react';
import { DEPARTMENTS, OFFICE_CONFIG } from '../data/mockData';
import { formatIstIsoDate } from '../utils/attendanceUtils';
import type {
  CreateEmployeePayload,
  DirectoryProfile,
  ServiceResult,
  UpdateEmployeePayload,
} from '../utils/employeeService';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';

interface EmployeeManagementPageProps {
  profiles: DirectoryProfile[];
  currentUserId: string;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onCreateEmployee: (
    payload: CreateEmployeePayload
  ) => Promise<ServiceResult<{ employeeCode: string; fullName: string }>>;
  onUpdateEmployee: (
    profileId: string,
    payload: UpdateEmployeePayload
  ) => Promise<ServiceResult<DirectoryProfile>>;
  onToggleActiveStatus: (
    profile: DirectoryProfile,
    nextIsActive: boolean
  ) => Promise<ServiceResult<DirectoryProfile>>;
}

const MIN_PASSWORD_LENGTH = 8;

const AVATAR_COLORS = [
  'bg-violet-600',
  'bg-navy-800',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-navy-700',
  'bg-violet-700',
];

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ML';
  return parts
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export const EmployeeManagementPage: React.FC<EmployeeManagementPageProps> = ({
  profiles,
  currentUserId,
  isLoading,
  error,
  onRefresh,
  onCreateEmployee,
  onUpdateEmployee,
  onToggleActiveStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Add Employee Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addEmployeeCode, setAddEmployeeCode] = useState('');
  const [addFullName, setAddFullName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addDepartment, setAddDepartment] = useState<string>('Engineering');
  const [addJobTitle, setAddJobTitle] = useState('');
  const [addJoinedDate, setAddJoinedDate] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Employee Modal state
  const [editingProfile, setEditingProfile] = useState<DirectoryProfile | null>(null);
  const [editEmployeeCode, setEditEmployeeCode] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editDepartment, setEditDepartment] = useState<string>('Engineering');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editJoinedDate, setEditJoinedDate] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const nextSuggestedCode = useMemo(() => {
    const maxNum = profiles.reduce((max, emp) => {
      const match = emp.employee_code.match(/(\d+)$/);
      const num = match ? Number.parseInt(match[1], 10) : 1000;
      return num > max ? num : max;
    }, 1000);
    return `ML-${maxNum + 1}`;
  }, [profiles]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>(DEPARTMENTS);
    for (const profile of profiles) {
      if (profile.department && profile.department.trim()) {
        set.add(profile.department.trim());
      }
    }
    return Array.from(set);
  }, [profiles]);

  const openAddModal = () => {
    setAddEmployeeCode(nextSuggestedCode);
    setAddFullName('');
    setAddEmail('');
    setAddPassword('');
    setShowAddPassword(false);
    setAddDepartment('Engineering');
    setAddJobTitle('');
    setAddJoinedDate(formatIstIsoDate(new Date()));
    setCreateError(null);
    setAddModalOpen(true);
  };

  const closeAddModal = () => {
    if (isCreating) return;
    setAddModalOpen(false);
    setAddPassword('');
    setShowAddPassword(false);
    setCreateError(null);
  };

  const openEditModal = (profile: DirectoryProfile) => {
    setEditingProfile(profile);
    setEditEmployeeCode(profile.employee_code);
    setEditFullName(profile.full_name);
    setEditDepartment(profile.department || 'Engineering');
    setEditJobTitle(profile.job_title);
    setEditJoinedDate(profile.joined_date ?? '');
    setEditError(null);
  };

  const closeEditModal = () => {
    if (isUpdating) return;
    setEditingProfile(null);
    setEditError(null);
  };

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isCreating) return;

    const cleanedCode = addEmployeeCode.trim().toUpperCase();
    const cleanedName = addFullName.trim();
    const cleanedEmail = addEmail.trim().toLowerCase();
    const cleanedJobTitle = addJobTitle.trim();
    const cleanedJoinedDate = addJoinedDate.trim();

    if (!cleanedCode) {
      setCreateError('Employee code is required.');
      return;
    }
    if (profiles.some((p) => p.employee_code.toUpperCase() === cleanedCode)) {
      setCreateError(`Employee code ${cleanedCode} already exists in the directory.`);
      return;
    }
    if (!cleanedName) {
      setCreateError('Full name is required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setCreateError('Please enter a valid work email address.');
      return;
    }
    if (addPassword.length < MIN_PASSWORD_LENGTH || !addPassword.trim()) {
      setCreateError(
        `Initial password must be at least ${MIN_PASSWORD_LENGTH} non-whitespace characters.`
      );
      return;
    }
    if (!cleanedJobTitle) {
      setCreateError('Job title is required.');
      return;
    }

    setCreateError(null);
    setIsCreating(true);

    try {
      const result = await onCreateEmployee({
        employee_code: cleanedCode,
        full_name: cleanedName,
        email: cleanedEmail,
        password: addPassword,
        department: addDepartment,
        job_title: cleanedJobTitle,
        joined_date: cleanedJoinedDate || formatIstIsoDate(new Date()),
      });

      if (!result.ok) {
        setCreateError(result.error);
        return;
      }

      setAddPassword('');
      setShowAddPassword(false);
      setAddModalOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  const handleEditSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingProfile || isUpdating) return;

    const cleanedCode = editEmployeeCode.trim().toUpperCase();
    const cleanedName = editFullName.trim();
    const cleanedJobTitle = editJobTitle.trim();
    const cleanedJoinedDate = editJoinedDate.trim();

    if (!cleanedCode) {
      setEditError('Employee code is required.');
      return;
    }
    if (
      profiles.some(
        (p) =>
          p.id !== editingProfile.id &&
          p.employee_code.toUpperCase() === cleanedCode
      )
    ) {
      setEditError(`Employee code ${cleanedCode} is already assigned to another profile.`);
      return;
    }
    if (!cleanedName) {
      setEditError('Full name is required.');
      return;
    }
    if (!cleanedJobTitle) {
      setEditError('Job title is required.');
      return;
    }

    setEditError(null);
    setIsUpdating(true);

    try {
      const result = await onUpdateEmployee(editingProfile.id, {
        employee_code: cleanedCode,
        full_name: cleanedName,
        department: editDepartment,
        job_title: cleanedJobTitle,
        joined_date: cleanedJoinedDate || null,
      });

      if (!result.ok) {
        setEditError(result.error);
        return;
      }

      setEditingProfile(null);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleStatus = async (profile: DirectoryProfile) => {
    if (togglingId) return;
    if (profile.id === currentUserId && profile.is_active) {
      setActionError('You cannot deactivate your own active administrator account.');
      return;
    }

    setActionError(null);
    setTogglingId(profile.id);
    try {
      const result = await onToggleActiveStatus(profile, !profile.is_active);
      if (!result.ok) {
        setActionError(result.error);
      }
    } finally {
      setTogglingId(null);
    }
  };

  const counts = useMemo(
    () => ({
      total: profiles.length,
      active: profiles.filter((p) => p.is_active).length,
      inactive: profiles.filter((p) => !p.is_active).length,
      admins: profiles.filter((p) => p.role === 'admin').length,
      employees: profiles.filter((p) => p.role === 'employee').length,
    }),
    [profiles]
  );

  const filteredProfiles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return profiles.filter((emp) => {
      const matchesQuery =
        !query ||
        emp.full_name.toLowerCase().includes(query) ||
        emp.employee_code.toLowerCase().includes(query) ||
        emp.email.toLowerCase().includes(query) ||
        emp.job_title.toLowerCase().includes(query) ||
        emp.department.toLowerCase().includes(query);

      const matchesDepartment =
        departmentFilter === 'All' || emp.department === departmentFilter;

      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Active' ? emp.is_active : !emp.is_active);

      return matchesQuery && matchesDepartment && matchesStatus;
    });
  }, [profiles, searchQuery, departmentFilter, statusFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== '' || departmentFilter !== 'All' || statusFilter !== 'All';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
              Employee Directory
            </h2>
            <span className="inline-flex items-center rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-800">
              {counts.active} active · {counts.total} total profiles
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Manage {OFFICE_CONFIG.officeName} employees at {OFFICE_CONFIG.locationLabel} ({OFFICE_CONFIG.officeTimeShort} IST) · {counts.inactive} inactive blocked from sign-in
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              void onRefresh();
            }}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-all"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin text-violet-600' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-200 hover:bg-violet-700 active:scale-[0.99] transition-all"
          >
            <UserPlus className="h-4 w-4" />
            <span>Add Employee</span>
          </button>
        </div>
      </div>

      {/* Quick Filter Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total Accounts',
            value: isLoading && profiles.length === 0 ? '—' : counts.total,
            filter: 'All' as const,
            accent: 'text-navy-950',
            clickable: true,
          },
          {
            label: 'Active Accounts',
            value: isLoading && profiles.length === 0 ? '—' : counts.active,
            filter: 'Active' as const,
            accent: 'text-emerald-600',
            clickable: true,
          },
          {
            label: 'Inactive Accounts',
            value: isLoading && profiles.length === 0 ? '—' : counts.inactive,
            filter: 'Inactive' as const,
            accent: 'text-slate-500',
            clickable: true,
          },
          {
            label: 'Employees / Admins',
            value:
              isLoading && profiles.length === 0
                ? '—'
                : `${counts.employees} / ${counts.admins}`,
            filter: 'All' as const,
            accent: 'text-violet-700',
            clickable: false,
          },
        ].map((chip) => {
          const isSelected = chip.clickable && statusFilter === chip.filter;
          return chip.clickable ? (
            <button
              key={chip.label}
              type="button"
              onClick={() => setStatusFilter(chip.filter)}
              className={`rounded-2xl border p-4 text-left transition-all ${
                isSelected
                  ? 'border-violet-400 bg-violet-50/40 ring-2 ring-violet-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300 shadow-card'
              }`}
            >
              <p className="text-xs font-semibold text-slate-500">{chip.label}</p>
              <p className={`mt-1.5 text-2xl font-bold tabular-nums ${chip.accent}`}>
                {chip.value}
              </p>
            </button>
          ) : (
            <div
              key={chip.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-card"
            >
              <p className="text-xs font-semibold text-slate-500">{chip.label}</p>
              <p className={`mt-1.5 text-2xl font-bold tabular-nums ${chip.accent}`}>
                {chip.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Action / RLS error banner */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <p className="font-medium leading-relaxed">{actionError}</p>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 hover:text-rose-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Directory fetch error banner when cached rows already exist */}
      {error && profiles.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <p className="font-medium">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Employee List Card */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6 flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by employee code, name, job title, or email..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-slate-400 hidden sm:block" />
              <select
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
              >
                <option value="All">All Departments</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Filter by account status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'All' | 'Active' | 'Inactive')
              }
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* Loading State (initial load) */}
        {isLoading && profiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
            <div>
              <p className="text-sm font-semibold text-navy-950">
                Loading employee directory...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Fetching verified profiles from Supabase.
              </p>
            </div>
          </div>
        ) : error && profiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div className="max-w-md">
              <p className="text-sm font-bold text-navy-950">
                Unable to load employee profiles
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : profiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
            <p className="text-sm font-semibold text-navy-950">
              No employees found in the directory
            </p>
            <p className="text-xs text-slate-500">
              Create your first employee profile using Add Employee.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Employee</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-6 py-3.5">Employee Code</th>
                    <th className="px-6 py-3.5">Employee</th>
                    <th className="px-6 py-3.5">Department</th>
                    <th className="px-6 py-3.5">Job Title</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProfiles.map((emp) => {
                    const isSelf = emp.id === currentUserId;
                    const isBusy = togglingId === emp.id;
                    const statusLabel = emp.is_active ? 'Active' : 'Inactive';

                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center rounded-lg bg-navy-50 px-2.5 py-1 text-xs font-bold tracking-wide text-navy-900 tabular-nums">
                            {emp.employee_code}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${getAvatarColor(emp.employee_code)}`}
                            >
                              {getInitials(emp.full_name)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="font-semibold text-navy-950">
                                  {emp.full_name}
                                </p>
                                {emp.role === 'admin' && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
                                    <Shield className="h-2.5 w-2.5" />
                                    Admin
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">{emp.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                            <Building2 className="h-3.5 w-3.5 text-slate-400" />
                            {emp.department}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs font-medium text-slate-600">
                          <p className="font-semibold text-navy-900">{emp.job_title}</p>
                          <p className="text-slate-500">
                            {emp.joined_date
                              ? `Joined ${emp.joined_date}`
                              : `${OFFICE_CONFIG.locationLabel}`}
                          </p>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <StatusBadge status={statusLabel} />
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:border-violet-400 hover:text-violet-700 disabled:opacity-50 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(emp)}
                              disabled={isBusy || (isSelf && emp.is_active)}
                              title={
                                isSelf && emp.is_active
                                  ? 'Cannot deactivate your own active admin account'
                                  : emp.is_active
                                    ? 'Deactivate employee account'
                                    : 'Activate employee account'
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                                emp.is_active
                                  ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100'
                                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Power className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {emp.is_active ? 'Deactivate' : 'Activate'}
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredProfiles.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-10 text-center text-sm text-slate-500"
                      >
                        <p>No employees found matching your search criteria.</p>
                        {hasActiveFilters && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setDepartmentFilter('All');
                              setStatusFilter('All');
                            }}
                            className="mt-2 text-xs font-semibold text-violet-600 hover:text-violet-700 underline"
                          >
                            Reset filters
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredProfiles.map((emp) => {
                const isSelf = emp.id === currentUserId;
                const isBusy = togglingId === emp.id;
                const statusLabel = emp.is_active ? 'Active' : 'Inactive';

                return (
                  <div key={emp.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${getAvatarColor(emp.employee_code)}`}
                        >
                          {getInitials(emp.full_name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-bold text-navy-950">
                              {emp.full_name}
                            </p>
                            <span className="rounded bg-navy-50 px-1.5 py-0.5 text-[11px] font-bold text-navy-800">
                              {emp.employee_code}
                            </span>
                            {emp.role === 'admin' && (
                              <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                                Admin
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500">{emp.job_title}</p>
                        </div>
                      </div>
                      <StatusBadge status={statusLabel} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Building2 className="h-3.5 w-3.5 text-violet-600" />
                        {emp.department}
                      </span>
                      {emp.joined_date && (
                        <span className="text-slate-500">Joined {emp.joined_date}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="truncate text-xs text-slate-500">{emp.email}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(emp)}
                          disabled={isBusy || (isSelf && emp.is_active)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                            emp.is_active
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Power className="h-3 w-3" />
                          )}
                          <span>{emp.is_active ? 'Deactivate' : 'Activate'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredProfiles.length === 0 && (
                <div className="p-8 text-center text-sm text-slate-500">
                  <p>No employees found matching your search criteria.</p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setDepartmentFilter('All');
                        setStatusFilter('All');
                      }}
                      className="mt-2 text-xs font-semibold text-violet-600 hover:text-violet-700 underline"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Add Employee Modal */}
      <Modal
        open={addModalOpen}
        onClose={closeAddModal}
        title="Add New Employee"
        subtitle={`Provision a Supabase Auth account and profile at ${OFFICE_CONFIG.locationLabel}.`}
      >
        <form onSubmit={handleCreateSubmit} noValidate className="space-y-4">
          {createError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p className="font-medium leading-relaxed">{createError}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="add-emp-code"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Employee Code
              </label>
              <input
                id="add-emp-code"
                type="text"
                value={addEmployeeCode}
                onChange={(e) => {
                  setAddEmployeeCode(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="e.g. ML-1001"
                disabled={isCreating}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="add-emp-joined"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Joined Date
              </label>
              <div className="relative mt-1.5">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="add-emp-joined"
                  type="date"
                  value={addJoinedDate}
                  onChange={(e) => setAddJoinedDate(e.target.value)}
                  disabled={isCreating}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="add-emp-name"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Full Name
            </label>
            <input
              id="add-emp-name"
              type="text"
              value={addFullName}
              onChange={(e) => {
                setAddFullName(e.target.value);
                if (createError) setCreateError(null);
              }}
              placeholder="e.g. Rhea Deshmukh"
              disabled={isCreating}
              required
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="add-emp-dept"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Department
              </label>
              <select
                id="add-emp-dept"
                value={addDepartment}
                onChange={(e) => setAddDepartment(e.target.value)}
                disabled={isCreating}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="add-emp-title"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Job Title
              </label>
              <div className="relative mt-1.5">
                <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="add-emp-title"
                  type="text"
                  value={addJobTitle}
                  onChange={(e) => {
                    setAddJobTitle(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="e.g. Product Analyst"
                  disabled={isCreating}
                  required
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="add-emp-email"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Work Email
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="add-emp-email"
                type="email"
                value={addEmail}
                onChange={(e) => {
                  setAddEmail(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="name@company.com"
                autoComplete="off"
                disabled={isCreating}
                required
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="add-emp-password"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Initial Password
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="add-emp-password"
                type={showAddPassword ? 'text' : 'password'}
                value={addPassword}
                onChange={(e) => {
                  setAddPassword(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                disabled={isCreating}
                required
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-10 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowAddPassword((prev) => !prev)}
                aria-label={showAddPassword ? 'Hide password' : 'Show password'}
                disabled={isCreating}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                {showAddPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Minimum 8 characters. Passwords are sent directly to the authentication service and never stored in browser state after submission.
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            Assigned role: <strong className="text-navy-900">Employee</strong> · Office:{' '}
            <strong className="text-navy-900">{OFFICE_CONFIG.locationLabel}</strong>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={closeAddModal}
              disabled={isCreating}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Create Employee</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Modal */}
      <Modal
        open={editingProfile !== null}
        onClose={closeEditModal}
        title="Edit Employee Profile"
        subtitle={
          editingProfile
            ? `Updating ${editingProfile.full_name} (${editingProfile.employee_code})`
            : undefined
        }
      >
        {editingProfile && (
          <form onSubmit={handleEditSubmit} noValidate className="space-y-4">
            {editError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <p className="font-medium leading-relaxed">{editError}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="edit-emp-code"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Employee Code
                </label>
                <input
                  id="edit-emp-code"
                  type="text"
                  value={editEmployeeCode}
                  onChange={(e) => {
                    setEditEmployeeCode(e.target.value);
                    if (editError) setEditError(null);
                  }}
                  disabled={isUpdating}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-emp-joined"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Joined Date
                </label>
                <div className="relative mt-1.5">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="edit-emp-joined"
                    type="date"
                    value={editJoinedDate}
                    onChange={(e) => setEditJoinedDate(e.target.value)}
                    disabled={isUpdating}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-emp-name"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Full Name
              </label>
              <input
                id="edit-emp-name"
                type="text"
                value={editFullName}
                onChange={(e) => {
                  setEditFullName(e.target.value);
                  if (editError) setEditError(null);
                }}
                disabled={isUpdating}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="edit-emp-dept"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Department
                </label>
                <select
                  id="edit-emp-dept"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  disabled={isUpdating}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
                >
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-emp-title"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Job Title
                </label>
                <div className="relative mt-1.5">
                  <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="edit-emp-title"
                    type="text"
                    value={editJobTitle}
                    onChange={(e) => {
                      setEditJobTitle(e.target.value);
                      if (editError) setEditError(null);
                    }}
                    disabled={isUpdating}
                    required
                    className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10 disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-navy-900">Work Email:</span>{' '}
                {editingProfile.email}
              </p>
              <p>
                <span className="font-semibold text-navy-900">Account Role:</span>{' '}
                <span className="capitalize">{editingProfile.role}</span> (read-only)
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={closeEditModal}
                disabled={isUpdating}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUpdating}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isUpdating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
