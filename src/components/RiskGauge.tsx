import React from 'react';
import { AlertTriangle, Cpu, Info, Radio, ShieldCheck } from 'lucide-react';
import { RiskDriversList } from '@/src/components/RiskDriversList';
import type { RiskLevel, RiskScore } from '@/src/lib/types';

interface RiskGaugeProps {
  risk: RiskScore;
  farmName: string;
  hasSensor: boolean;
}

const LEVEL_STYLES: Record<
  RiskLevel,
  { stroke: string; text: string; bgSurface: string }
> = {
  Safe: {
    stroke: '#10b981',
    text: 'text-emerald-600 dark:text-emerald-400',
    bgSurface: 'bg-emerald-500/10 border-emerald-500/30',
  },
  Watch: {
    stroke: '#eab308',
    text: 'text-amber-600 dark:text-yellow-400',
    bgSurface: 'bg-yellow-500/10 border-yellow-500/30',
  },
  Warning: {
    stroke: '#f97316',
    text: 'text-orange-600 dark:text-orange-400',
    bgSurface: 'bg-orange-500/10 border-orange-500/30',
  },
  Critical: {
    stroke: '#ef4444',
    text: 'text-red-600 dark:text-red-400',
    bgSurface: 'bg-red-500/10 border-red-500/30',
  },
};

export const RiskGauge: React.FC<RiskGaugeProps> = ({ risk, farmName, hasSensor }) => {
  const style = LEVEL_STYLES[risk.level];
  const clamped = Math.max(0, Math.min(100, risk.score));
  const radius = 84;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Selected Plot Wilt Risk Index (5–10 Day Forecast)
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
            {farmName}
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          {hasSensor && !risk.is_virtual_estimate ? (
            <>
              <Cpu className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <span>ESP32 Live Soil Node</span>
            </>
          ) : (
            <>
              <Radio className="h-4 w-4 text-sky-500" aria-hidden="true" />
              <span>Estimated Data (Open-Meteo + Satellite)</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col items-center py-2">
        <svg
          viewBox="0 0 220 128"
          className="w-full max-w-[260px] overflow-visible"
          role="img"
          aria-label={`Risk score ${clamped} out of 100, level ${risk.levelHi}`}
        >
          <path
            d="M 26 110 A 84 84 0 0 1 194 110"
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M 26 110 A 84 84 0 0 1 194 110"
            fill="none"
            stroke={style.stroke}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
          <text
            x="110"
            y="84"
            textAnchor="middle"
            className="fill-slate-900 dark:fill-white font-mono text-4xl font-bold tabular-nums"
          >
            {clamped}
          </text>
          <text
            x="110"
            y="108"
            textAnchor="middle"
            className="fill-slate-500 dark:fill-slate-400 text-xs"
          >
            out of 100 · {risk.levelHi}
          </text>
        </svg>

        <div
          className={`mt-2 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold ${style.bgSurface} ${style.text}`}
          data-testid="risk-level-banner"
        >
          {risk.level === 'Safe' ? (
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{risk.levelHi} Risk Level</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{clamped}/100</span>
        </div>
      </div>

      <RiskDriversList
        factors={risk.shap_json}
        isVirtual={risk.is_virtual_estimate}
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <span>{risk.calibration_notice}</span>
      </div>
    </div>
  );
};
