import React from 'react';
import { CloudSun, Droplets, History, Radio, Sprout, Thermometer } from 'lucide-react';
import type { ShapFactorContribution } from '@/src/lib/types';

interface RiskDriversListProps {
  factors: ShapFactorContribution[];
  isVirtual?: boolean;
  compact?: boolean;
}

const FACTOR_META: Record<
  ShapFactorContribution['key'],
  {
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    iconBox: string;
    barColor: string;
  }
> = {
  SoilTempFit: {
    icon: Thermometer,
    iconBox: 'bg-orange-500/15 text-orange-400',
    barColor: 'bg-orange-400',
  },
  MoistureStress: {
    icon: Droplets,
    iconBox: 'bg-sky-500/15 text-sky-400',
    barColor: 'bg-sky-400',
  },
  FieldMemory: {
    icon: History,
    iconBox: 'bg-rose-500/15 text-rose-400',
    barColor: 'bg-rose-400',
  },
  StageWeight: {
    icon: Sprout,
    iconBox: 'bg-emerald-500/15 text-emerald-400',
    barColor: 'bg-emerald-400',
  },
  WeatherTrend: {
    icon: CloudSun,
    iconBox: 'bg-indigo-500/15 text-indigo-400',
    barColor: 'bg-indigo-400',
  },
};

export const RiskDriversList: React.FC<RiskDriversListProps> = ({
  factors,
  isVirtual = false,
  compact = false,
}) => {
  const topDrivers = factors.slice(0, 3);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-slate-300">
          Primary Risk Drivers
        </span>
        {isVirtual && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-400">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Virtual Sensor Estimate</span>
          </span>
        )}
      </div>

      <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/55">
        {topDrivers.map((factor) => {
          const meta = FACTOR_META[factor.key];
          const Icon = meta.icon;
          const impactColor =
            factor.rawScore >= 70
              ? 'text-red-400'
              : factor.rawScore >= 45
                ? 'text-amber-400'
                : 'text-emerald-400';

          return (
            <div
              key={factor.key}
              className={`flex items-start gap-3 ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}
            >
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconBox}`}
              >
                <Icon className="h-4 w-4" aria-hidden={true} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-100">
                    {factor.labelHi}
                  </span>
                  <span className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${impactColor}`}>
                    +{factor.weightedPoints} pts
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-snug text-slate-400">
                  {factor.reasonHi}
                </p>
                {!compact && (
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
                    <div
                      className={`h-full rounded-full ${meta.barColor}`}
                      style={{ width: `${Math.min(100, Math.max(8, factor.rawScore))}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
