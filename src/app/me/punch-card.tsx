"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { punch, type PunchResult } from "./actions";
import { formatMinutes, formatTimeIst, workedMs, type PunchEvent } from "@/lib/attendance";
import { StatusBadge } from "@/components/ui/status-badge";
import { cardClass } from "@/components/ui/styles";
import { IconAlert, IconCheck, IconInfo, IconLogin, IconLogout, IconSpinner } from "@/components/icons";

type Props = {
  events: PunchEvent[];
  isLate: boolean;
  isEarly: boolean;
  requiredMinutes: number;
  opensAt: string; // "09:30"
  lateAfter: string; // "09:40"
  radiusM: number;
  gpsLimitM: number; // accuracy the server needs; the browser stops waiting once it gets this good
  closedReason: string | null; // "Sunday is the weekly off" etc.
  serverNow: number; // ms, to correct a wrong phone clock in the timer
};

type Msg = { kind: "ok" | "error"; text: string };

function errorText(r: PunchResult): string {
  switch (r.error) {
    case "outside":
      return `You are ${r.distance_m} m from the office. Check-in works within ${r.limit_m} m. Move closer and try again.`;
    case "weak_gps":
      if (r.accuracy_m && r.accuracy_m > 500) {
        return `This device only gave a rough location (±${r.accuracy_m} m). Laptops and PCs have no GPS, so they cannot check in. Use your phone: turn Location on, allow "Precise location" for your browser, and try again.`;
      }
      return r.accuracy_m && r.accuracy_m > 0
        ? `GPS signal is weak (±${r.accuracy_m} m, needs ±${r.limit_m} m or better). Go outside or near a window, wait a few seconds, and try again.`
        : "GPS signal is weak. Go outside or near a window, wait a few seconds, and try again.";
    case "too_early":
      return `Check-in opens at ${r.opens_at}.`;
    case "holiday":
      return `Today is a holiday (${r.holiday}). No check-in needed.`;
    case "weekly_off":
      return "Today is the weekly off. No check-in needed.";
    case "already_checked_in":
      return "You are already checked in.";
    case "not_checked_in":
      return "You are not checked in.";
    case "on_leave":
      return "You are on approved leave today. No check-in needed.";
    case "marked_absent":
      return "Today was marked absent by HR. Please contact HR.";
    case "inactive":
      return "Your account is not active. Please contact HR.";
    case "invalid_location":
      return "Could not read your location. Please try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}

function locationErrorText(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) {
    return "Location is blocked for this site. Allow it: tap the lock/settings icon next to the address bar → Permissions → Location → Allow, then try again. Also make sure location is on in your phone settings.";
  }
  if (err.code === err.TIMEOUT) return "Finding your location took too long. Move near a window and try again.";
  return "Your location is not available. Turn on location (GPS) on your phone and try again.";
}

/**
 * Phones often give a rough first location (Wi-Fi / mobile tower, hundreds of metres) and
 * sharpen it over the next few seconds as the GPS locks on. Instead of taking the first
 * reading, watch for up to `maxWaitMs`, keep the most accurate one, and stop early as soon as
 * it is accurate enough. The server still makes the final decision.
 */
function getBestPosition(
  targetM: number,
  maxWaitMs: number,
  onProgress: (accuracyM: number) => void,
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject({ code: 2, PERMISSION_DENIED: 1, TIMEOUT: 3 } as GeolocationPositionError);
      return;
    }
    let best: GeolocationPosition | null = null;
    let finished = false;
    let watchId = 0;
    // Assigned below, after finish() which clears it, is defined.
    // eslint-disable-next-line prefer-const
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (fn: () => void) => {
      if (finished) return;
      finished = true;
      navigator.geolocation.clearWatch(watchId);
      if (timer) clearTimeout(timer);
      fn();
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
        onProgress(Math.round(best.coords.accuracy));
        if (pos.coords.accuracy <= targetM) finish(() => resolve(pos));
      },
      (err) => {
        // A blocked permission is final; other errors can recover if we already have a reading.
        if (err.code === err.PERMISSION_DENIED || !best) finish(() => reject(err));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: maxWaitMs },
    );

    timer = setTimeout(
      () => finish(() => (best ? resolve(best) : reject({ code: 3, PERMISSION_DENIED: 1, TIMEOUT: 3 } as GeolocationPositionError))),
      maxWaitMs,
    );
  });
}

export function PunchCard(p: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<false | "locating" | "saving">(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [, startTransition] = useTransition();
  const [msg, setMsg] = useState<Msg | null>(null);
  const [offset] = useState(() => p.serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);

  const checkedIn = p.events.length > 0 && p.events[p.events.length - 1].type === "check_in";
  const firstIn = p.events.find((e) => e.type === "check_in")?.at ?? null;
  const lastOut = [...p.events].reverse().find((e) => e.type === "check_out")?.at ?? null;

  useEffect(() => {
    if (!checkedIn) return;
    const id = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(id);
  }, [checkedIn, offset]);

  const worked = useMemo(() => Math.floor(workedMs(p.events, now) / 60000), [p.events, now]);
  const pct = Math.min(100, Math.round((worked / p.requiredMinutes) * 100));
  const remaining = Math.max(0, p.requiredMinutes - worked);
  // wall-clock time since the first check-in (to now while checked in, otherwise to the last check-out)
  const elapsed = useMemo(() => {
    if (!firstIn) return null;
    const end = checkedIn ? now : lastOut ? new Date(lastOut).getTime() : now;
    return Math.max(0, Math.floor((end - new Date(firstIn).getTime()) / 60000));
  }, [firstIn, lastOut, checkedIn, now]);

  async function onPunch() {
    const kind = checkedIn ? "check_out" : "check_in";
    setMsg(null);
    setBusy("locating");
    setAccuracy(null);
    let pos: GeolocationPosition;
    try {
      pos = await getBestPosition(p.gpsLimitM, 20000, setAccuracy);
    } catch (e) {
      setBusy(false);
      setMsg({ kind: "error", text: locationErrorText(e as GeolocationPositionError) });
      return;
    }
    setBusy("saving");
    const r = await punch({
      kind,
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    });
    setBusy(false);
    if (!r.ok) {
      setMsg({ kind: "error", text: errorText(r) });
      return;
    }
    const at = formatTimeIst(r.at);
    setMsg({
      kind: "ok",
      text:
        kind === "check_in"
          ? `Checked in at ${at}${r.is_late ? " (late)" : ""}.`
          : `Checked out at ${at}. Worked ${formatMinutes(r.worked_minutes)} today${r.is_early_departure ? " (less than required)" : ""}.`,
    });
    startTransition(() => router.refresh());
  }

  const state = p.closedReason ? "closed" : checkedIn ? "in" : firstIn ? "out" : "none";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className={`${cardClass} p-4 sm:p-6 lg:col-span-2`} aria-labelledby="today-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="today-heading" className="text-base font-semibold text-ink">
              Today
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              {state === "closed" ? p.closedReason : state === "in" ? "You are checked in." : state === "out" ? "You have checked out." : "You have not checked in yet."}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge tone={state === "closed" ? "neutral" : state === "in" ? "success" : state === "out" ? "info" : "neutral"}>
              {state === "closed" ? "Day off" : state === "in" ? "Checked in" : state === "out" ? "Checked out" : "Not checked in"}
            </StatusBadge>
            {firstIn && p.isLate ? <StatusBadge tone="warning">Late</StatusBadge> : null}
            {state === "out" && p.isEarly ? <StatusBadge tone="neutral">Left early</StatusBadge> : null}
          </div>
        </div>

        {p.closedReason ? null : (
          <button
            type="button"
            onClick={onPunch}
            disabled={busy !== false}
            className={`mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold shadow-sm transition disabled:cursor-wait disabled:opacity-70 ${
              checkedIn ? "bg-coral text-brand-dark hover:brightness-95" : "bg-brand text-white hover:bg-brand-hover"
            }`}
          >
            {busy ? <IconSpinner className="h-5 w-5" /> : checkedIn ? <IconLogout className="h-5 w-5" /> : <IconLogin className="h-5 w-5" />}
            {busy === "locating"
              ? accuracy
                ? `Improving GPS… ±${accuracy} m`
                : "Finding your location…"
              : busy === "saving"
                ? "Saving…"
                : checkedIn
                  ? "Check out"
                  : "Check in"}
          </button>
        )}

        {msg ? (
          <p
            role={msg.kind === "ok" ? "status" : "alert"}
            className={`mt-4 flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm text-brand-dark ${msg.kind === "ok" ? "bg-success-soft" : "bg-danger-soft"}`}
          >
            {msg.kind === "ok" ? <IconCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />}
            <span>{msg.text}</span>
          </p>
        ) : null}

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="First check-in" value={formatTimeIst(firstIn)} />
          <Stat label="Last check-out" value={formatTimeIst(lastOut)} />
          <Stat label="Since first check-in" value={elapsed === null ? "—" : formatMinutes(elapsed)} />
          <Stat label="Worked" value={formatMinutes(worked)} strong />
          <Stat label="Required" value={formatMinutes(p.requiredMinutes)} />
          <Stat label="Remaining" value={remaining > 0 ? formatMinutes(remaining) : "Done"} />
        </dl>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Progress towards required hours</span>
            <span>{pct}%</span>
          </div>
          <div
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-brand-soft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-label="Progress towards required hours"
          >
            <div className={`h-full rounded-full transition-[width] ${pct >= 100 ? "bg-success" : "bg-brand"}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">Lunch is paid and counts as work time.</p>
        </div>
      </section>

      <aside className={`${cardClass} h-fit p-4 sm:p-5`} aria-label="Attendance rules">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
          <IconInfo className="h-5 w-5 text-brand" /> How check-in works
        </h2>
        <ul className="mt-3 space-y-2.5 text-sm text-ink-muted">
          <li>Check-in opens at {p.opensAt}. On time until {p.lateAfter}; later check-ins are marked late.</li>
          <li>You must be within {p.radiusM} m of the office. The server checks this, not your phone.</li>
          <li>Your location is read only when you tap the button, and only admins can see it.</li>
          <li>Use your phone with Location on. Laptops and PCs have no GPS.</li>
          <li>Forgot to check out? Send a correction under Leave &amp; corrections within 2 working days.</li>
        </ul>
      </aside>
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg bg-canvas px-3 py-2.5">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className={`mt-0.5 text-base ${strong ? "font-semibold text-brand" : "font-medium text-ink"}`}>{value}</dd>
    </div>
  );
}
