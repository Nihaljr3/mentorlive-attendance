"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { punch, type PunchResult } from "./actions";
import { formatMinutes, formatTimeIst, workedMs, type PunchEvent } from "@/lib/attendance";
import { badgeCoral, badgeSoft, cardClass } from "@/components/ui/styles";

type Props = {
  events: PunchEvent[];
  isLate: boolean;
  requiredMinutes: number;
  opensAt: string; // "09:30"
  lateAfter: string; // "09:40"
  radiusM: number;
  closedReason: string | null; // "Sunday is the weekly off" etc.
  serverNow: number; // ms, to correct a wrong phone clock in the timer
};

type Msg = { kind: "ok" | "error"; text: string };

function errorText(r: PunchResult): string {
  switch (r.error) {
    case "outside":
      return `You are ${r.distance_m} m from the office. Check-in works within ${r.limit_m} m. Move closer and try again.`;
    case "weak_gps":
      return r.accuracy_m && r.accuracy_m > 0
        ? `GPS signal is weak (±${r.accuracy_m} m, needs ±${r.limit_m} m or better). Turn on precise location, move near a window, and try again.`
        : "GPS signal is weak. Turn on precise location, move near a window, and try again.";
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

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject({ code: 2, PERMISSION_DENIED: 1, TIMEOUT: 3 } as GeolocationPositionError);
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    });
  });
}

export function PunchCard(p: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<false | "locating" | "saving">(false);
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

  async function onPunch() {
    const kind = checkedIn ? "check_out" : "check_in";
    setMsg(null);
    setBusy("locating");
    let pos: GeolocationPosition;
    try {
      pos = await getPosition();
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

  return (
    <section className={`${cardClass} space-y-5`} aria-labelledby="today-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="today-heading" className="text-lg font-semibold text-brand">
          Today
        </h2>
        {p.closedReason ? (
          <span className={badgeSoft}>{p.closedReason}</span>
        ) : checkedIn ? (
          <span className={badgeSoft}>Checked in</span>
        ) : firstIn ? (
          <span className={badgeSoft}>Checked out</span>
        ) : (
          <span className={badgeSoft}>Not checked in</span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <Stat label="First in" value={formatTimeIst(firstIn)} flag={firstIn && p.isLate ? "Late" : undefined} />
        <Stat label="Last out" value={formatTimeIst(lastOut)} />
        <Stat label="Worked" value={formatMinutes(worked)} live={checkedIn} />
      </div>

      <div>
        <div
          className="h-3 overflow-hidden rounded-full bg-brand-soft"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Progress towards required hours"
        >
          <div className="h-full rounded-full bg-coral transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-ink-muted">
          {remaining > 0
            ? `${formatMinutes(remaining)} left of ${formatMinutes(p.requiredMinutes)} (lunch included)`
            : `Required ${formatMinutes(p.requiredMinutes)} completed`}
        </p>
      </div>

      {p.closedReason ? null : (
        <button
          type="button"
          onClick={onPunch}
          disabled={busy !== false}
          className={`flex h-16 w-full items-center justify-center rounded-2xl text-lg font-bold shadow-sm transition disabled:cursor-wait disabled:opacity-70 ${
            checkedIn ? "bg-coral text-brand-dark hover:brightness-95" : "bg-brand text-white hover:bg-brand-hover"
          }`}
        >
          {busy === "locating" ? "Finding your location…" : busy === "saving" ? "Saving…" : checkedIn ? "Check out" : "Check in"}
        </button>
      )}

      {msg ? (
        <p
          role={msg.kind === "ok" ? "status" : "alert"}
          className={
            msg.kind === "ok"
              ? "rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-dark"
              : "rounded-lg border border-coral bg-[#fff1ef] px-3 py-2 text-sm text-brand-dark"
          }
        >
          {msg.text}
        </p>
      ) : null}

      <p className="text-xs text-ink-muted">
        Check-in opens {p.opensAt}; on time until {p.lateAfter}. You must be within {p.radiusM} m of the office. Your location is
        read only when you tap the button.
      </p>
    </section>
  );
}

function Stat({ label, value, flag, live }: { label: string; value: string; flag?: string; live?: boolean }) {
  return (
    <div className="rounded-xl bg-brand-soft/60 px-2 py-3">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="mt-0.5 text-base font-semibold text-ink" aria-live={live ? "off" : undefined}>
        {value}
      </p>
      {flag ? <span className={`${badgeCoral} mt-1`}>{flag}</span> : null}
    </div>
  );
}
