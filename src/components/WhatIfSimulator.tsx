import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Sliders, Sparkles } from 'lucide-react';
import { RiskDriversList } from '@/src/components/RiskDriversList';
import { Button } from '@/src/components/ui/button';
import { STAGE_LABELS_HI } from '@/src/lib/riskEngine';
import type { CropStage, FarmSummary, WhatIfResult } from '@/src/lib/types';

interface WhatIfSimulatorProps {
  summary: FarmSummary;
}

export const WhatIfSimulator: React.FC<WhatIfSimulatorProps> = ({ summary }) => {
  const [soilMoist, setSoilMoist] = useState<number>(summary.latestReading.soil_moist);
  const [soilTemp, setSoilTemp] = useState<number>(summary.latestReading.soil_temp);
  const [stage, setStage] = useState<CropStage>(summary.cycle.stage);
  const [applyTrichoderma, setApplyTrichoderma] = useState<boolean>(false);
  const [irrigateLightly, setIrrigateLightly] = useState<boolean>(false);
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSoilMoist(summary.latestReading.soil_moist);
    setSoilTemp(summary.latestReading.soil_temp);
    setStage(summary.cycle.stage);
    setApplyTrichoderma(false);
    setIrrigateLightly(false);
  }, [summary.farm.id]);

  const runSimulation = async (overrides?: {
    soil_moist?: number;
    soil_temp?: number;
    stage?: CropStage;
    irrigate_lightly?: boolean;
    apply_trichoderma?: boolean;
  }) => {
    setLoading(true);
    try {
      const payload = {
        soil_moist: overrides?.soil_moist ?? soilMoist,
        soil_temp: overrides?.soil_temp ?? soilTemp,
        stage: overrides?.stage ?? stage,
        irrigate_lightly: overrides?.irrigate_lightly ?? irrigateLightly,
        apply_trichoderma: overrides?.apply_trichoderma ?? applyTrichoderma,
      };
      const res = await fetch(`/api/farms/${summary.farm.id}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as WhatIfResult;
        setResult(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSimulation();
    }, 150);
    return () => clearTimeout(timer);
  }, [soilMoist, soilTemp, stage, applyTrichoderma, irrigateLightly, summary.farm.id]);

  const applyDemoIntervention = () => {
    const targetMoist = Math.min(30, Math.max(25, Number((summary.latestReading.soil_moist + 7.2).toFixed(1))));
    const targetTemp = Math.max(21, Number((summary.latestReading.soil_temp - 2.1).toFixed(1)));
    setSoilMoist(targetMoist);
    setSoilTemp(targetTemp);
    setIrrigateLightly(true);
    setApplyTrichoderma(true);
    void runSimulation({
      soil_moist: targetMoist,
      soil_temp: targetTemp,
      stage,
      irrigate_lightly: true,
      apply_trichoderma: true,
    });
  };

  const resetInputs = () => {
    setSoilMoist(summary.latestReading.soil_moist);
    setSoilTemp(summary.latestReading.soil_temp);
    setStage(summary.cycle.stage);
    setIrrigateLightly(false);
    setApplyTrichoderma(false);
  };

  const chartData =
    result?.baseline_forecast.map((b, i) => ({
      day: b.dayLabelHi,
      baseline: b.score,
      simulated: result.simulated_forecast[i]?.score ?? b.score,
    })) ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            What-If Simulator (Intervention Testing)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adjust soil moisture, temperature, crop stage, or Trichoderma treatment for {summary.farm.name} to see how the 7-day risk trajectory responds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={applyDemoIntervention}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Try Light Irrigation + Trichoderma</span>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={resetInputs}>
            Reset
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Sliders className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            <span>Soil & Treatment Controls</span>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="sim-moist" className="font-medium text-slate-700 dark:text-slate-300">
                Soil Moisture (% VWC)
              </label>
              <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                {soilMoist.toFixed(1)}%
              </span>
            </div>
            <input
              id="sim-moist"
              type="range"
              min={10}
              max={45}
              step={0.5}
              value={soilMoist}
              onChange={(e) => {
                setIrrigateLightly(false);
                setSoilMoist(Number(e.target.value));
              }}
              className="mt-2 w-full accent-emerald-500"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>10% (Severe Dry)</span>
              <span>28% (Balanced)</span>
              <span>45% (Waterlogged)</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="sim-temp" className="font-medium text-slate-700 dark:text-slate-300">
                Soil Temperature (°C)
              </label>
              <span className="font-mono font-semibold tabular-nums text-orange-600 dark:text-orange-400">
                {soilTemp.toFixed(1)}°C
              </span>
            </div>
            <input
              id="sim-temp"
              type="range"
              min={14}
              max={36}
              step={0.5}
              value={soilTemp}
              onChange={(e) => setSoilTemp(Number(e.target.value))}
              className="mt-2 w-full accent-orange-500"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>14°C (Cool)</span>
              <span>27.5°C (Peak Wilt Band)</span>
              <span>36°C (Hot)</span>
            </div>
          </div>

          <div>
            <label htmlFor="sim-stage" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Crop Stage
            </label>
            <select
              id="sim-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as CropStage)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {(Object.keys(STAGE_LABELS_HI) as CropStage[]).map((st) => (
                <option key={st} value={st}>
                  {STAGE_LABELS_HI[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={applyTrichoderma}
                onChange={(e) => setApplyTrichoderma(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              <span>Apply Trichoderma Bio-Control</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={irrigateLightly}
                onChange={(e) => setIrrigateLightly(e.target.checked)}
                className="h-4 w-4 rounded accent-sky-500"
              />
              <span>Apply Light Cooling Irrigation</span>
            </label>
          </div>
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-7">
          {result ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Baseline Score</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.baseline_score}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Simulated Score</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {result.simulated_score} ({result.simulated_level_hi})
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Risk Change</div>
                  <div
                    data-testid="sim-delta"
                    className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                      result.delta <= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {result.delta > 0 ? `+${result.delta}` : result.delta} pts
                  </div>
                </div>
              </div>

              <RiskDriversList factors={result.shap_json} compact />

              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="baseline"
                      name="Baseline (No Action)"
                      stroke="#ef4444"
                      strokeDasharray="4 4"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="simulated"
                      name="Simulated Scenario"
                      stroke="#10b981"
                      strokeWidth={2.5}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              {loading ? 'Running simulation...' : 'Adjust sliders to run a what-if simulation.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
