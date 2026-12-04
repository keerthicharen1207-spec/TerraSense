import React from 'react';
import type { ShapFactorContribution } from '@/src/lib/types';

interface ShapBreakdownProps {
  factors: ShapFactorContribution[];
}

export const ShapBreakdown: React.FC<ShapBreakdownProps> = ({ factors }) => {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Why This Risk Score (SHAP-Style Factor Breakdown)
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Weighted contribution per driver (0–100 scale)
        </span>
      </div>

      <div className="space-y-3">
        {factors.map((factor) => {
          const pct = Math.min(100, Math.max(4, factor.rawScore));
          const isHigh = factor.rawScore >= 65;
          const isMid = factor.rawScore >= 40 && factor.rawScore < 65;
          const barColor = isHigh
            ? 'bg-red-500'
            : isMid
              ? 'bg-amber-500'
              : 'bg-emerald-500';
          const deltaSign = factor.shapDelta >= 0 ? `+${factor.shapDelta}` : `${factor.shapDelta}`;

          return (
            <div
              key={factor.key}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {factor.labelHi}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  +{factor.weightedPoints} pts ({deltaSign} delta · weight {Math.round(factor.weight * 100)}%)
                </span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                {factor.reasonHi}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
