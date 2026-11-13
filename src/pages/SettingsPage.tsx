import React, { useState } from 'react';
import {
  Save,
  RotateCcw,
  Building2,
  Clock,
  Mail,
  Network,
  ShieldCheck,
  Loader2,
  Info,
} from 'lucide-react';
import type { AttendanceSettings } from '../types/attendance';
import { DEFAULT_SETTINGS } from '../data/mockData';

interface SettingsPageProps {
  settings: AttendanceSettings;
  isAdmin?: boolean;
  isSaving?: boolean;
  onSaveSettings: (nextSettings: AttendanceSettings) => void;
}

const WORKING_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  isAdmin = true,
  isSaving = false,
  onSaveSettings,
}) => {
  const [draft, setDraft] = useState<AttendanceSettings>(settings);
  const [prevSettings, setPrevSettings] = useState<AttendanceSettings>(settings);

  if (settings !== prevSettings) {
    setPrevSettings(settings);
    setDraft(settings);
  }

  const toggleDay = (day: string) => {
    if (!isAdmin) return;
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
    if (!isAdmin) return;
    onSaveSettings(draft);
  };

  const handleReset = () => {
    if (!isAdmin) return;
    setDraft(DEFAULT_SETTINGS);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-navy-950">
              mentorLive Office Settings
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-700 border border-violet-100">
              <ShieldCheck className="h-3 w-3" />
              <span>Policy 2.0</span>
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Configure office policy parameters, timings, summary notifications, and network preferences.
          </p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleReset}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#54258B] px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#291448] disabled:opacity-50 transition-colors"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        )}
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 flex items-center gap-2">
          <Info className="h-4 w-4 shrink-0 text-amber-600" />
          <span>View-only mode: Only administrators can modify office policy settings.</span>
        </div>
      )}

      {/* Attendance Policy 2.0 Configuration */}
      <section className="rounded-2xl border border-violet-200 bg-white p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-[#54258B]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-navy-950">
                Attendance Policy 2.0 Configuration
              </h3>
              <p className="text-xs text-slate-500">
                Governs check-in windows, required shift duration, and regularization handling
              </p>
            </div>
          </div>
          <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">
            Effective: {draft.policyEffectiveDate}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="policy-effective-date"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Policy Effective Date
            </label>
            <input
              id="policy-effective-date"
              type="date"
              disabled={!isAdmin}
              value={draft.policyEffectiveDate}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, policyEffectiveDate: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Records prior to this date follow legacy policy
            </p>
          </div>

          <div>
            <label
              htmlFor="earliest-check-in"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Earliest Check-In Time
            </label>
            <input
              id="earliest-check-in"
              type="time"
              disabled={!isAdmin}
              value={draft.earliestCheckIn}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, earliestCheckIn: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Check-in disabled before this time (08:30 AM IST)
            </p>
          </div>

          <div>
            <label
              htmlFor="normal-check-in-deadline"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Normal Check-In Deadline
            </label>
            <input
              id="normal-check-in-deadline"
              type="time"
              disabled={!isAdmin}
              value={draft.normalCheckInDeadline}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, normalCheckInDeadline: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Check-in after 10:00 AM requires late regularization
            </p>
          </div>

          <div>
            <label
              htmlFor="required-elapsed-hours"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Required Elapsed Shift (Hours)
            </label>
            <input
              id="required-elapsed-hours"
              type="number"
              step="0.5"
              min="4"
              max="12"
              disabled={!isAdmin}
              value={draft.requiredElapsedHours}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  requiredElapsedHours: Number(e.target.value) || 7.0,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              7.0h total from check-in (60m lunch included)
            </p>
          </div>

          <div>
            <label
              htmlFor="lunch-duration"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Lunch Break Included (Minutes)
            </label>
            <input
              id="lunch-duration"
              type="number"
              step="15"
              min="0"
              max="120"
              disabled={!isAdmin}
              value={draft.lunchDurationMinutes}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  lunchDurationMinutes: Number(e.target.value) || 60,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Already included in 7h elapsed duration
            </p>
          </div>

          <div>
            <label
              htmlFor="half-day-policy"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Half-Day Regularization Rule
            </label>
            <select
              id="half-day-policy"
              disabled={!isAdmin}
              value={draft.halfDayPolicy}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  halfDayPolicy:
                    e.target.value === 'flag_only' ? 'flag_only' : 'deduct_half_day',
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            >
              <option value="deduct_half_day">Deduct Half Day (Status: half_day)</option>
              <option value="flag_only">Flag Only (Keep Full Day)</option>
            </select>
            <p className="mt-1 text-[11px] text-slate-400">
              Applied when regularization is rejected by admin
            </p>
          </div>
        </div>
      </section>

      {/* Organization Details */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Office Identity &amp; Timezone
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
              disabled={!isAdmin}
              value={draft.officeName}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeName: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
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
              disabled={!isAdmin}
              value={draft.officeLocation}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeLocation: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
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

      {/* Legacy Office Hours & Working Days */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-5">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Legacy Schedule &amp; Working Days
            </h3>
            <p className="text-xs text-slate-500">
              Fallback parameters for attendance before Policy 2.0 effective date
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="office-open"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Legacy Opening Time
            </label>
            <input
              id="office-open"
              type="time"
              disabled={!isAdmin}
              value={draft.officeOpen}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeOpen: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="office-close"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Legacy Closing Time
            </label>
            <input
              id="office-close"
              type="time"
              disabled={!isAdmin}
              value={draft.officeClose}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, officeClose: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="late-cutoff"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Legacy Late Threshold
            </label>
            <input
              id="late-cutoff"
              type="time"
              disabled={!isAdmin}
              value={draft.lateCutoff}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, lateCutoff: e.target.value }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="net-hours"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Net Target Hours
            </label>
            <input
              id="net-hours"
              type="number"
              min={1}
              max={12}
              disabled={!isAdmin}
              value={draft.netWorkingHoursTarget}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  netWorkingHoursTarget: Number(e.target.value) || 6,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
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
                  disabled={isSunday || !isAdmin}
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

      {/* Daily Summary Reporting */}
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
              Automated daily summary dispatch destination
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
              disabled={!isAdmin}
              value={draft.dailySummaryTimeIst}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  dailySummaryTimeIst: e.target.value,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label
              htmlFor="digest-recipient"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Summary Recipient Email
            </label>
            <input
              id="digest-recipient"
              type="email"
              disabled={!isAdmin}
              value={draft.dailySummaryRecipient}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  dailySummaryRecipient: e.target.value,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
            />
          </div>
        </div>
      </section>

      {/* Network Verification & Security */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
            <Network className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-navy-950">
              Office Public IP Verification
            </h3>
            <p className="text-xs text-slate-500">
              Configured public IP for office network presence verification
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="office-ip"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Allowed Office Public IP Address
          </label>
          <input
            id="office-ip"
            type="text"
            disabled={!isAdmin}
            placeholder="e.g. 103.21.244.0 or leave empty to disable IP restriction"
            value={draft.allowedOfficeIp}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, allowedOfficeIp: e.target.value }))
            }
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-navy-950 focus:border-[#54258B] focus:outline-none focus:ring-4 focus:ring-[#54258B]/10 disabled:bg-slate-50"
          />
        </div>
      </section>
    </form>
  );
};
