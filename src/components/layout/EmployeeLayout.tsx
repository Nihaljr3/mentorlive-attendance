import React, { useEffect, useState } from 'react';
import { LogOut, CalendarDays, Building2 } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { PwaInstallBanner } from '../ui/PwaInstallBanner';
import type { Employee } from '../../types/attendance';
import { formatIstHeaderDate } from '../../utils/attendanceUtils';

interface EmployeeLayoutProps {
  employee: Employee;
  children: React.ReactNode;
  onLogout: () => void;
}

export const EmployeeLayout: React.FC<EmployeeLayoutProps> = ({
  employee,
  children,
  onLogout,
}) => {
  const [todayLabel, setTodayLabel] = useState(() =>
    formatIstHeaderDate(new Date())
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTodayLabel(formatIstHeaderDate(new Date()));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const initials = employee.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <span className="hidden sm:inline-flex items-center rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
              Employee Portal
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden lg:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-600">
              <Building2 className="h-3.5 w-3.5 text-navy-700" />
              <span>mentorLive Office · 10 AM–4 PM</span>
            </div>

            <div className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium text-slate-600">
              <CalendarDays className="h-3.5 w-3.5 text-violet-600" />
              <span>{todayLabel}</span>
            </div>

            <div className="h-5 w-px bg-slate-200 hidden md:block" />

            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${employee.avatarColor}`}
              >
                {initials}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-navy-950">
                  {employee.name}
                </p>
                <p className="text-[11px] text-slate-500">{employee.id}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-navy-950 transition-colors touch-manipulation cursor-pointer select-none"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 space-y-6 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]">
        <PwaInstallBanner />
        {children}
      </main>
    </div>
  );
};
