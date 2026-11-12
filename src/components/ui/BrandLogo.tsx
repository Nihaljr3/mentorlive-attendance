import React from 'react';
import { Clock } from 'lucide-react';

interface BrandLogoProps {
  variant?: 'default' | 'light';
  size?: 'sm' | 'md' | 'lg';
  showTag?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'default',
  size = 'md',
  showTag = true,
}) => {
  const isLight = variant === 'light';

  const iconSizes = {
    sm: 'h-8 w-8 rounded-lg',
    md: 'h-9 w-9 rounded-xl',
    lg: 'h-11 w-11 rounded-xl',
  };

  const titleSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-2xl',
  };

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${iconSizes[size]} relative flex items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-violet-600 shadow-sm ring-1 ring-violet-500/20`}
      >
        <Clock className={size === 'lg' ? 'h-5 w-5 text-white' : 'h-4 w-4 text-white'} strokeWidth={2.4} />
        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-violet-500" />
      </div>

      <div className="flex flex-col leading-none">
        <div className={`flex items-baseline gap-1 font-bold tracking-tight ${titleSizes[size]}`}>
          <span className={isLight ? 'text-white' : 'text-navy-950'}>mentor</span>
          <span className={isLight ? 'text-violet-300' : 'text-violet-600'}>Live</span>
        </div>
        {showTag && (
          <span
            className={`mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
              isLight ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Attendance
          </span>
        )}
      </div>
    </div>
  );
};

