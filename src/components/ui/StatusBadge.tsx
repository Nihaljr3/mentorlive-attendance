import React from 'react';
import type {
  AccountStatus,
  AttendanceStatus,
  LeaveStatus,
} from '../../types/attendance';

type BadgeVariant =
  | AttendanceStatus
  | AccountStatus
  | LeaveStatus
  | 'Checked In'
  | 'Completed'
  | 'Not Checked In'
  | 'Rejected';

interface StatusBadgeProps {
  status: BadgeVariant;
  size?: 'sm' | 'md';
}

const STYLE_MAP: Record<
  BadgeVariant,
  { bg: string; text: string; dot: string; ring: string }
> = {
  Present: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-200/80',
  },
  Active: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-200/80',
  },
  Approved: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-200/80',
  },
  Completed: {
    bg: 'bg-navy-50',
    text: 'text-navy-800',
    dot: 'bg-navy-700',
    ring: 'ring-navy-200/80',
  },
  'Checked In': {
    bg: 'bg-violet-50',
    text: 'text-violet-700',
    dot: 'bg-violet-600',
    ring: 'ring-violet-200/80',
  },
  Late: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    dot: 'bg-amber-500',
    ring: 'ring-amber-200/80',
  },
  'Half Day': {
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    dot: 'bg-orange-500',
    ring: 'ring-orange-200/80',
  },
  Pending: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    dot: 'bg-amber-500',
    ring: 'ring-amber-200/80',
  },
  Incomplete: {
    bg: 'bg-violet-50',
    text: 'text-violet-700',
    dot: 'bg-violet-500',
    ring: 'ring-violet-200/80',
  },
  'On Leave': {
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    dot: 'bg-sky-500',
    ring: 'ring-sky-200/80',
  },
  Leave: {
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    dot: 'bg-sky-500',
    ring: 'ring-sky-200/80',
  },
  Absent: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
    ring: 'ring-rose-200/80',
  },
  Declined: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
    ring: 'ring-rose-200/80',
  },
  Rejected: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
    ring: 'ring-rose-200/80',
  },
  Inactive: {
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    dot: 'bg-slate-400',
    ring: 'ring-slate-200',
  },
  Cancelled: {
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    dot: 'bg-slate-400',
    ring: 'ring-slate-200',
  },
  'Not Checked In': {
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    dot: 'bg-slate-400',
    ring: 'ring-slate-200',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const style = STYLE_MAP[status];
  const padding = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset whitespace-nowrap ${padding} ${style.bg} ${style.text} ${style.ring}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  );
};

