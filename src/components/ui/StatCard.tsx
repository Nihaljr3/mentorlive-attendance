import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'navy' | 'violet' | 'emerald' | 'amber' | 'rose';
  active?: boolean;
  onClick?: () => void;
}

const TONE_CLASSES: Record<
  NonNullable<StatCardProps['tone']>,
  { iconBg: string; iconColor: string; activeRing: string }
> = {
  navy: {
    iconBg: 'bg-navy-50',
    iconColor: 'text-navy-800',
    activeRing: 'ring-2 ring-navy-700 border-navy-300',
  },
  violet: {
    iconBg: 'bg-violet-50',
    iconColor: 'text-violet-600',
    activeRing: 'ring-2 ring-violet-600 border-violet-300',
  },
  emerald: {
    iconBg: 'bg-emerald-50',
    iconColor: 'text-emerald-600',
    activeRing: 'ring-2 ring-emerald-600 border-emerald-300',
  },
  amber: {
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
    activeRing: 'ring-2 ring-amber-500 border-amber-300',
  },
  rose: {
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
    activeRing: 'ring-2 ring-rose-500 border-rose-300',
  },
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'navy',
  active = false,
  onClick,
}) => {
  const styles = TONE_CLASSES[tone];
  const interactiveClasses = onClick
    ? 'cursor-pointer hover:border-slate-300 hover:shadow-card-hover transition-all duration-150 text-left w-full'
    : '';

  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
          {title}
        </p>
        <p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-navy-950 tabular-nums">
          {value}
        </p>
        {subtitle && (
          <p className="mt-1.5 text-xs font-medium text-slate-500 truncate">{subtitle}</p>
        )}
      </div>
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${styles.iconBg} ${styles.iconColor}`}
      >
        <Icon className="h-5 w-5" strokeWidth={2} />
      </div>
    </div>
  );

  const baseClass = `rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-card ${
    active ? styles.activeRing : ''
  } ${interactiveClasses}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};

