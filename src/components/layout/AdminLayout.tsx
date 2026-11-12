import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  BarChart3,
  CalendarCheck2,
  Settings,
  Menu,
  X,
  LogOut,
  CalendarDays,
  ChevronRight,
} from 'lucide-react';
import type { AdminSection } from '../../types/attendance';
import { BrandLogo } from '../ui/BrandLogo';
import { OFFICE_CONFIG, SINGLE_ADMIN } from '../../data/mockData';
import { formatIstHeaderDate } from '../../utils/attendanceUtils';

interface AdminLayoutProps {
  activeSection: AdminSection;
  onNavigate: (section: AdminSection) => void;
  pendingLeavesCount: number;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AdminSection;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'overview',
    label: 'Admin Dashboard',
    description: 'Live attendance, corrections, audit trail & 4 PM IST summary',
    icon: LayoutDashboard,
  },
  {
    id: 'employees',
    label: 'Employee Management',
    description: '10–30 employee directory & account status',
    icon: Users,
  },
  {
    id: 'reports',
    label: 'Attendance Reports',
    description: 'Daily 4 PM IST summary, trends & exports',
    icon: BarChart3,
  },
  {
    id: 'leaves',
    label: 'Leave Management',
    description: 'Review & approve leave requests',
    icon: CalendarCheck2,
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Office hours, lunch break, IP & digest policy',
    icon: Settings,
  },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeSection,
  onNavigate,
  pendingLeavesCount,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [todayFormatted, setTodayFormatted] = useState(() =>
    formatIstHeaderDate(new Date())
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTodayFormatted(formatIstHeaderDate(new Date()));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const currentMeta =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const handleSelect = (section: AdminSection) => {
    onNavigate(section);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy-950 text-white">
      {/* Sidebar Header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <BrandLogo variant="light" size="sm" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Sidebar Workspace Pill */}
      <div className="px-4 pt-5 pb-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-300">
            Admin Console · {OFFICE_CONFIG.officeName}
          </p>
          <p className="mt-0.5 text-xs font-medium text-slate-200 truncate">
            {OFFICE_CONFIG.locationLabel} · {OFFICE_CONFIG.officeTimeShort}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Mon–Sat · Lunch {OFFICE_CONFIG.lunchBreakShort}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav
        className="flex-1 space-y-1 px-3 py-3 overflow-y-auto"
        aria-label="Admin navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all ${
                isActive
                  ? 'bg-violet-600 text-white shadow-sm shadow-violet-950/40'
                  : 'text-slate-300 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-400 group-hover:text-violet-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'leaves' && pendingLeavesCount > 0 ? (
                <span
                  className={`ml-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${
                    isActive
                      ? 'bg-white text-violet-700'
                      : 'bg-violet-500/25 text-violet-200'
                  }`}
                >
                  {pendingLeavesCount}
                </span>
              ) : (
                isActive && (
                  <ChevronRight className="h-4 w-4 shrink-0 text-violet-200" />
                )
              )}
            </button>
          );
        })}
      </nav>

      {/* Single Administrator Profile */}
      <div className="border-t border-white/10 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
              NI
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {SINGLE_ADMIN.name} (Admin)
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {SINGLE_ADMIN.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 border-r border-slate-200">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-navy-900 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base sm:text-lg font-bold text-navy-950">
                  {currentMeta.label}
                </h1>
                <p className="hidden sm:block truncate text-xs text-slate-500">
                  {currentMeta.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="hidden sm:inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">
                Demo Data
              </span>
              <div className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-600">
                <CalendarDays className="h-3.5 w-3.5 text-violet-600" />
                <span>{todayFormatted} · IST</span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-navy-950 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 bg-white px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
};
