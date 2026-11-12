import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Building2,
  Mail,
  Briefcase,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AccountStatus,
  Department,
  Employee,
} from '../types/attendance';
import { DEPARTMENTS, OFFICE_CONFIG } from '../data/mockData';
import { formatIstIsoDate } from '../utils/attendanceUtils';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';

interface EmployeeManagementPageProps {
  employees: Employee[];
  onAddEmployee: (employee: Employee) => void;
  onUpdateStatus: (employeeId: string, nextStatus: AccountStatus) => void;
}

const AVATAR_COLORS = [
  'bg-violet-600',
  'bg-navy-800',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-navy-700',
  'bg-violet-700',
];

export const EmployeeManagementPage: React.FC<EmployeeManagementPageProps> = ({
  employees,
  onAddEmployee,
  onUpdateStatus,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | AccountStatus>('All');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [idError, setIdError] = useState('');

  // Form state for adding a new employee
  const nextSuggestedId = useMemo(() => {
    const maxNum = employees.reduce((max, emp) => {
      const match = emp.id.match(/(\d+)$/);
      const num = match ? Number.parseInt(match[1], 10) : 1000;
      return num > max ? num : max;
    }, 1014);
    return `ML-${maxNum + 1}`;
  }, [employees]);

  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState('');
  const [formDepartment, setFormDepartment] = useState<Department>('Engineering');
  const [formStatus, setFormStatus] = useState<AccountStatus>('Active');

  const openAddModal = () => {
    setFormId(nextSuggestedId);
    setFormName('');
    setFormEmail('');
    setFormRole('');
    setFormDepartment('Engineering');
    setFormStatus('Active');
    setIdError('');
    setAddModalOpen(true);
  };

  const handleCreateEmployee = (event: React.FormEvent) => {
    event.preventDefault();
    if (employees.length >= 30) {
      setIdError('Maximum supported team size of 30 employees reached.');
      return;
    }
    const cleanedName = formName.trim();
    if (!cleanedName) return;

    const cleanedId = (formId.trim() || nextSuggestedId).toUpperCase();
    if (employees.some((e) => e.id.toUpperCase() === cleanedId)) {
      setIdError(`Employee ID ${cleanedId} already exists in the roster.`);
      return;
    }

    const generatedEmail =
      formEmail.trim() ||
      `${cleanedName.toLowerCase().replace(/\s+/g, '.')}@mentorlive.demo`;

    const newEmployee: Employee = {
      id: cleanedId,
      name: cleanedName,
      email: generatedEmail,
      role: formRole.trim() || 'Team Member',
      department: formDepartment,
      accountStatus: formStatus,
      shift: '10:00 AM – 04:00 PM IST',
      location: 'mentorLive Office',
      joinedDate: formatIstIsoDate(new Date()),
      avatarColor: AVATAR_COLORS[employees.length % AVATAR_COLORS.length],
    };

    onAddEmployee(newEmployee);
    setAddModalOpen(false);
  };

  const counts = useMemo(
    () => ({
      total: employees.length,
      active: employees.filter((e) => e.accountStatus === 'Active').length,
      onLeave: employees.filter((e) => e.accountStatus === 'On Leave').length,
      inactive: employees.filter((e) => e.accountStatus === 'Inactive').length,
    }),
    [employees]
  );

  const filteredEmployees = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      const matchesQuery =
        !query ||
        emp.name.toLowerCase().includes(query) ||
        emp.id.toLowerCase().includes(query) ||
        emp.email.toLowerCase().includes(query) ||
        emp.role.toLowerCase().includes(query);

      const matchesDepartment =
        departmentFilter === 'All' || emp.department === departmentFilter;

      const matchesStatus =
        statusFilter === 'All' || emp.accountStatus === statusFilter;

      return matchesQuery && matchesDepartment && matchesStatus;
    });
  }, [employees, searchQuery, departmentFilter, statusFilter]);

  const getInitials = (name: string) =>
    name
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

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
              {counts.active + counts.onLeave} scheduled Mon–Sat · {counts.total} / 30 roster
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Manage 10–30 {OFFICE_CONFIG.officeName} employees at {OFFICE_CONFIG.locationLabel} ({OFFICE_CONFIG.officeTimeShort} IST) · {counts.inactive} inactive excluded from daily attendance · Sample Data
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-200 hover:bg-violet-700 active:scale-[0.99] transition-all self-start sm:self-auto"
        >
          <UserPlus className="h-4 w-4" />
          <span>Add Employee</span>
        </button>
      </div>

      {/* Quick Filter Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total Employees',
            value: counts.total,
            filter: 'All' as const,
            accent: 'text-navy-950',
          },
          {
            label: 'Active Accounts',
            value: counts.active,
            filter: 'Active' as const,
            accent: 'text-emerald-600',
          },
          {
            label: 'On Leave',
            value: counts.onLeave,
            filter: 'On Leave' as const,
            accent: 'text-sky-600',
          },
          {
            label: 'Inactive',
            value: counts.inactive,
            filter: 'Inactive' as const,
            accent: 'text-slate-500',
          },
        ].map((chip) => {
          const isSelected = statusFilter === chip.filter;
          return (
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
          );
        })}
      </div>

      {/* Employee List Card */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6 flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Employee ID, name, role, or email..."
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
                {DEPARTMENTS.map((dept) => (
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
                setStatusFilter(e.target.value as 'All' | AccountStatus)
              }
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-900 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="On Leave">On Leave</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* Desktop & Tablet Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3.5">Employee ID</th>
                <th className="px-6 py-3.5">Employee Name</th>
                <th className="px-6 py-3.5">Department</th>
                <th className="px-6 py-3.5">Office & Schedule</th>
                <th className="px-6 py-3.5">Account Status</th>
                <th className="px-6 py-3.5 text-right">Manage Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredEmployees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center rounded-lg bg-navy-50 px-2.5 py-1 text-xs font-bold tracking-wide text-navy-900 tabular-nums">
                      {emp.id}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${emp.avatarColor}`}
                      >
                        {getInitials(emp.name)}
                      </div>
                      <div>
                        <p className="font-semibold text-navy-950">{emp.name}</p>
                        <p className="text-xs text-slate-500">
                          {emp.role} · {emp.email}
                        </p>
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
                    <p className="font-semibold text-navy-900">{emp.location}</p>
                    <p className="text-slate-500">{emp.shift}</p>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <StatusBadge status={emp.accountStatus} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right">
                    <select
                      aria-label={`Change account status for ${emp.name}`}
                      value={emp.accountStatus}
                      onChange={(e) =>
                        onUpdateStatus(emp.id, e.target.value as AccountStatus)
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:border-violet-400 focus:border-violet-500 focus:outline-none"
                    >
                      <option value="Active">Active</option>
                      <option value="On Leave">On Leave</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </td>
                </tr>
              ))}
              {filteredEmployees.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    No employees found matching your search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card Stack */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredEmployees.map((emp) => (
            <div key={emp.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${emp.avatarColor}`}
                  >
                    {getInitials(emp.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-bold text-navy-950">
                        {emp.name}
                      </p>
                      <span className="rounded bg-navy-50 px-1.5 py-0.5 text-[11px] font-bold text-navy-800">
                        {emp.id}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">{emp.role}</p>
                  </div>
                </div>
                <StatusBadge status={emp.accountStatus} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Building2 className="h-3.5 w-3.5 text-violet-600" />
                  {emp.department}
                </span>
                <span>{emp.location}</span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="truncate text-xs text-slate-400">{emp.email}</span>
                <select
                  aria-label={`Change account status for ${emp.name}`}
                  value={emp.accountStatus}
                  onChange={(e) =>
                    onUpdateStatus(emp.id, e.target.value as AccountStatus)
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900"
                >
                  <option value="Active">Active</option>
                  <option value="On Leave">On Leave</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>
          ))}
          {filteredEmployees.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              No employees found matching your search criteria.
            </div>
          )}
        </div>
      </section>

      {/* Add Employee Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add New Employee"
        subtitle={`Onboard an employee at ${OFFICE_CONFIG.locationLabel} (${OFFICE_CONFIG.officeTimeShort} IST).`}
      >
        <form onSubmit={handleCreateEmployee} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="add-emp-id"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Employee ID
              </label>
              <input
                id="add-emp-id"
                type="text"
                value={formId}
                onChange={(e) => {
                  setFormId(e.target.value);
                  if (idError) setIdError('');
                }}
                required
                className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
              />
              {idError && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {idError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="add-emp-status"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Account Status
              </label>
              <select
                id="add-emp-status"
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as AccountStatus)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
              >
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="add-emp-name"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Employee Name
            </label>
            <input
              id="add-emp-name"
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Rhea Deshmukh"
              required
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="add-emp-dept"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Department
            </label>
            <select
              id="add-emp-dept"
              value={formDepartment}
              onChange={(e) => setFormDepartment(e.target.value as Department)}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="add-emp-role"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
              >
                Role / Title
              </label>
              <div className="relative mt-1.5">
                <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="add-emp-role"
                  type="text"
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  placeholder="e.g. Product Analyst"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                />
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
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="auto-generated if blank"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            Assigned location: <strong className="text-navy-900">{OFFICE_CONFIG.locationLabel}</strong> · Hours: <strong className="text-navy-900">{OFFICE_CONFIG.officeTimeShort} IST</strong> (Mon–Sat)
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Save Employee
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
