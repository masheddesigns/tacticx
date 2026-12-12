import React from 'react';
import { LucideIcon, Search } from 'lucide-react';

export type TxCardVariant = 'surface' | 'elevated' | 'accent' | 'interactive';

export interface TxCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: TxCardVariant;
  padded?: boolean;
}

const CARD_VARIANTS: Record<TxCardVariant, string> = {
  surface: 'bg-surface-card border-surface-border shadow-sm',
  elevated: 'bg-surface-cardMuted border-surface-border shadow-sm',
  accent: 'bg-surface-card border-surface-border border-t-2 border-t-brand-500 shadow-sm',
  interactive:
    'bg-surface-card border-surface-border shadow-sm hover:border-brand-500/50 transition-all active:scale-[0.99]',
};

export const TxCard: React.FC<TxCardProps> = ({
  variant = 'surface',
  padded = true,
  className = '',
  children,
  ...rest
}) => (
  <div
    className={`rounded-lg border ${CARD_VARIANTS[variant]} ${padded ? 'p-4' : ''} ${className}`}
    {...rest}
  >
    {children}
  </div>
);

export type TxBadgeTone = 'accent' | 'live' | 'neutral' | 'info' | 'warning' | 'success';

const BADGE_TONES: Record<TxBadgeTone, string> = {
  accent: 'bg-brand-500/15 text-brand-500 border-brand-500/30',
  live: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  neutral: 'bg-surface-cardMuted text-slate-300 border-surface-border',
  info: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  warning: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

export const TxBadge: React.FC<{
  tone?: TxBadgeTone;
  className?: string;
  children: React.ReactNode;
}> = ({ tone = 'neutral', className = '', children }) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold ${BADGE_TONES[tone]} ${className}`}
  >
    {children}
  </span>
);

export interface TxTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}

export function TxTabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  className = '',
}: {
  tabs: TxTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar ${className}`}>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`sq-tab-text inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
              active
                ? 'bg-[#C2FF38] text-[#0B101C] border-[#C2FF38] shadow-sm font-bold'
                : 'bg-surface-card text-slate-600 dark:text-slate-300 border-surface-border hover:text-slate-900 dark:hover:text-white hover:border-surface-borderLight'
            }`}
          >
            {Icon && <Icon className="w-3.5 h-3.5" />}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  active ? 'bg-white/20 text-white' : 'bg-surface-cardMuted text-slate-500 dark:text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const TxSearchInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = 'Search...', className = '' }) => (
  <div className={`relative ${className}`}>
    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full pl-8 pr-3 py-2 rounded-xl bg-surface-base border border-surface-border text-xs text-slate-900 dark:text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500/60 transition-colors"
    />
  </div>
);

export const TxSectionHeader: React.FC<{
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ icon: Icon, title, subtitle, right }) => (
  <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="flex items-center gap-2 min-w-0">
      {Icon && <Icon className="w-4 h-4 text-brand-500 shrink-0" />}
      <div className="min-w-0">
        <h2 className="text-lg font-extrabold uppercase tracking-[-0.02em] text-slate-900 dark:text-white truncate font-display">{title}</h2>
        {subtitle && <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">{subtitle}</p>}
      </div>
    </div>
    {right && <div className="shrink-0">{right}</div>}
  </div>
);

export const TxEmptyState: React.FC<{
  icon?: LucideIcon;
  title: string;
  description?: string;
}> = ({ icon: Icon, title, description }) => (
  <TxCard className="p-8 text-center space-y-2">
    {Icon && <Icon className="w-6 h-6 text-slate-500 mx-auto" />}
    <div className="text-sm font-semibold text-slate-900 dark:text-slate-200">{title}</div>
    {description && <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">{description}</p>}
  </TxCard>
);
