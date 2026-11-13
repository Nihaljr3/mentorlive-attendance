export const OFFICE_TIMEZONE = 'Asia/Kolkata';

export const POLICY_DEFAULTS = {
  policy_effective_date: '2026-11-14',
  earliest_check_in: '08:30:00',
  normal_check_in_deadline: '10:00:00',
  required_elapsed_hours: 7.0,
  lunch_duration_minutes: 60,
  net_working_hours_target: 6.0,
  half_day_policy: 'deduct_half_day' as const,
  legacy_late_after: '10:15:00',
};

export interface OfficeSettings {
  id?: boolean;
  office_name?: string;
  timezone?: string;
  opening_time?: string;
  closing_time?: string;
  lunch_start?: string;
  lunch_end?: string;
  late_after?: string;
  weekly_holiday?: number;
  daily_summary_time?: string;
  admin_email?: string;
  office_public_ip?: string | null;
  policy_effective_date?: string;
  earliest_check_in?: string;
  normal_check_in_deadline?: string;
  required_elapsed_hours?: number;
  lunch_duration_minutes?: number;
  net_working_hours_target?: number;
  half_day_policy?: 'deduct_half_day' | 'flag_only';
}

export interface IstParts {
  isoDate: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  totalSeconds: number;
  timeString: string;
}

export function getIstParts(date: Date): IstParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: OFFICE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  const year = Number.parseInt(get('year'), 10);
  const month = Number.parseInt(get('month'), 10);
  const day = Number.parseInt(get('day'), 10);
  const rawHour = Number.parseInt(get('hour'), 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number.parseInt(get('minute'), 10);
  const second = Number.parseInt(get('second'), 10);

  const pad = (n: number) => String(n).padStart(2, '0');
  const isoDate = `${year}-${pad(month)}-${pad(day)}`;
  const timeString = `${pad(hour)}:${pad(minute)}:${pad(second)}`;
  const totalSeconds = hour * 3600 + minute * 60 + second;

  return {
    isoDate,
    year,
    month,
    day,
    hour,
    minute,
    second,
    totalSeconds,
    timeString,
  };
}

export function timeStringToSeconds(timeStr: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(':').map((p) => Number.parseInt(p, 10) || 0);
  const hours = parts[0] || 0;
  const minutes = parts[1] || 0;
  const seconds = parts[2] || 0;
  return hours * 3600 + minutes * 60 + seconds;
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || '*';
  const allowedOrigins = [
    'https://mentorlive-attendance.vercel.app',
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:4173',
  ];

  const isAllowed =
    allowedOrigins.includes(origin) ||
    origin.endsWith('.vercel.app');

  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : '*',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  };
}

export function jsonResponse(
  req: Request,
  status: number,
  body: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

export function isRecoveryJwt(token: string): boolean {
  try {
    const segments = token.split('.');
    if (segments.length !== 3) return false;
    const base64 = segments[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    const decoded = atob(padded);
    const payload = JSON.parse(decoded) as { amr?: unknown };
    if (!Array.isArray(payload.amr)) return false;
    return payload.amr.some(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        (entry as { method?: unknown }).method === 'recovery'
    );
  } catch {
    return false;
  }
}

export function sanitizeIpCandidate(raw: string): string | null {
  let candidate = raw.trim();
  if (!candidate) return null;

  if (candidate.startsWith('[')) {
    const closingIdx = candidate.indexOf(']');
    if (closingIdx === -1) return null;
    candidate = candidate.slice(1, closingIdx);
  } else if (candidate.includes('.') && candidate.includes(':')) {
    candidate = candidate.split(':')[0] ?? '';
  }

  const ipv4Pattern =
    /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  const ipv6Pattern = /^[0-9a-fA-F:]+$/;

  if (ipv4Pattern.test(candidate)) return candidate;
  if (candidate.includes(':') && ipv6Pattern.test(candidate)) return candidate;
  return null;
}

export function extractClientIp(req: Request): string | null {
  const xForwardedFor = req.headers.get('x-forwarded-for');
  if (xForwardedFor) {
    const firstHop = xForwardedFor.split(',')[0] ?? '';
    const parsed = sanitizeIpCandidate(firstHop);
    if (parsed) return parsed;
  }

  const cfConnectingIp = req.headers.get('cf-connecting-ip');
  if (cfConnectingIp) {
    const parsed = sanitizeIpCandidate(cfConnectingIp);
    if (parsed) return parsed;
  }

  const xRealIp = req.headers.get('x-real-ip');
  if (xRealIp) {
    const parsed = sanitizeIpCandidate(xRealIp);
    if (parsed) return parsed;
  }

  return null;
}

