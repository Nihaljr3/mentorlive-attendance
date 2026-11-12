import React, { useState } from 'react';
import {
  Save,
  RotateCcw,
  Building2,
  Clock,
  Bell,
  Shield,
  Mail,
  Network,
} from 'lucide-react';
import type { AttendanceSettings } from '../types/attendance';
import { DEFAULT_SETTINGS } from '../data/mockData';

interface SettingsPageProps {
  settings: AttendanceSettings;
  onSaveSettings: (nextSettings: AttendanceSettings) => void;
}

const WORKING_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSaveSettings,
}) => {
  const [draft, setDraft] = useState<AttendanceSettings>(settings);

  const toggleDay = (day: string) => {
    if (day === 'Sun') return; // Sunday is weekly holiday per mentorLive office policy
    setDraft((prev) => {
      const exists = prev.workingDays.includes(day);
      return {
        ...prev,
        workingDays: exists
          ? prev.workingDays.filter((d) => d !== day)
          : [...prev.workingDays, day],
      };
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onSaveSettings(draft);
  };

  const handleReset = () => {
    setDraft(DEFAULT_SETTINGS);
    onSaveSettings(DEFAULT_SETTINGS);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
            mentorLive Office Settings
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Configure office hours, lunch break, 4:00 PM IST summary recipient, and future IP verification.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-violet-700"
          >
            <Save className="h-4 w-4" />
            Save Settings
          </button>
        </div>
      </div>

      {/* Organization Details */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Office Identity & Timezone
            </h3>
            <p className="text-xs text-slate-500">
              Single office configuration supporting 10–30 employees
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="office-name"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Office Name
            </label>
            <input
              id="office-name"
              type="text"
              value={draft.officeName}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeName: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="office-location"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Attendance Location Label
            </label>
            <input
              id="office-location"
              type="text"
              value={draft.officeLocation}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeLocation: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="office-tz"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Timezone
            </label>
            <input
              id="office-tz"
              type="text"
              value={draft.timezone}
              readOnly
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700"
            />
          </div>
        </div>
      </section>

      {/* Office Hours, Lunch & Working Days */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Schedule, Lunch Break & Attendance Cutoff
            </h3>
            <p className="text-xs text-slate-500">
              10:00 AM – 4:00 PM IST with 1:00 PM – 2:00 PM lunch (5 hours net working time)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="office-open"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Office Opening
            </label>
            <input
              id="office-open"
              type="time"
              value={draft.officeOpen}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeOpen: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="office-close"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Office Closing
            </label>
            <input
              id="office-close"
              type="time"
              value={draft.officeClose}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeClose: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="late-cutoff"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Late Threshold (At/After = Late)
            </label>
            <input
              id="late-cutoff"
              type="time"
              value={draft.lateCutoff}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, lateCutoff: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="lunch-start"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Lunch Break Start
            </label>
            <input
              id="lunch-start"
              type="time"
              value={draft.lunchStart}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, lunchStart: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="lunch-end"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Lunch Break End
            </label>
            <input
              id="lunch-end"
              type="time"
              value={draft.lunchEnd}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, lunchEnd: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="net-hours"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Net Daily Hours Target
            </label>
            <input
              id="net-hours"
              type="number"
              min={1}
              max={12}
              value={draft.netWorkingHoursTarget}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  netWorkingHoursTarget: Number(e.target.value) || 5,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2.5">
            Working Days (Monday – Saturday · Sunday Weekly Holiday)
          </p>
          <div className="flex flex-wrap gap-2">
            {WORKING_WEEKDAYS.map((day) => {
              const isSunday = day === 'Sun';
              const active = !isSunday && draft.workingDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={isSunday}
                  onClick={() => toggleDay(day)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                    isSunday
                      ? 'cursor-not-allowed border border-rose-200 bg-rose-50 text-rose-600'
                      : active
                        ? 'bg-navy-950 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {isSunday ? 'Sun (Holiday)' : day}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Daily 4:00 PM IST Reporting */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
            <Mail className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Daily Attendance Summary Reporting
            </h3>
            <p className="text-xs text-slate-500">
              Automated 4:00 PM IST summary destination
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="digest-time"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Daily Summary Time (IST)
            </label>
            <input
              id="digest-time"
              type="time"
              value={draft.dailySummaryTimeIst}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  dailySummaryTimeIst: e.target.value,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>

          <div>
            <label
              htmlFor="digest-recipient"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Summary Email Recipient
            </label>
            <input
              id="digest-recipient"
              type="email"
              value={draft.dailySummaryRecipient}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  dailySummaryRecipient: e.target.value,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>
        </div>
      </section>

      {/* Office IP Verification (Configurable for Future Backend) + Notifications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <Network className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Office IP Verification & Alerts
            </h3>
            <p className="text-xs text-slate-500">
              Configurable for future backend / Supabase enforcement (no fake Wi-Fi check)
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-navy-950">
                Office Public IP Verification (Future Backend Rule)
              </p>
              <p className="text-xs text-slate-500">
                Store an allowed office public IP/CIDR for server-side punch validation once backend auth is enabled.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.enableOfficeIpVerification}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  enableOfficeIpVerification: !prev.enableOfficeIpVerification,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                draft.enableOfficeIpVerification ? 'bg-violet-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                  draft.enableOfficeIpVerification ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div>
            <label
              htmlFor="allowed-office-ip"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Allowed Office Public IP / CIDR
            </label>
            <input
              id="allowed-office-ip"
              type="text"
              value={draft.allowedOfficeIp}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, allowedOfficeIp: e.target.value }))
              }
              placeholder="e.g. 203.0.113.10 or 203.0.113.0/24 (optional for later)"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-4 focus:ring-violet-500/10"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
          {[
            {
              key: 'autoRemindMissedCheckOut' as const,
              title: 'Flag Missed Check-Out as Incomplete',
              desc: 'Employees who check in without checking out by 4:00 PM IST are marked Incomplete.',
              icon: Shield,
            },
            {
              key: 'emailNotifications' as const,
              title: 'Enable 4:00 PM IST Email Summary Digest',
              desc: `Send end-of-day summary to ${draft.dailySummaryRecipient} once backend mail service is connected.`,
              icon: Bell,
            },
          ].map((toggle) => {
            const checked = draft[toggle.key];
            return (
              <div
                key={toggle.key}
                className="flex items-center justify-between gap-4 py-3.5 last:pb-0"
              >
                <div>
                  <p className="text-sm font-semibold text-navy-950">
                    {toggle.title}
                  </p>
                  <p className="text-xs text-slate-500">{toggle.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      [toggle.key]: !prev[toggle.key],
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    checked ? 'bg-violet-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                      checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </form>
  );
};
