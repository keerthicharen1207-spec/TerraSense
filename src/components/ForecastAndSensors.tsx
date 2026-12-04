import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CloudSun } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { ForecastDay, RiskLevel, WeatherData } from '@/src/lib/types';

interface ForecastAndSensorsProps {
  forecast: ForecastDay[];
  weather: WeatherData;
  hasSensor: boolean;
  onSimulateSensorTick: () => Promise<void>;
  simulatingTick: boolean;
}

const LEVEL_BORDER: Record<RiskLevel, string> = {
  Safe: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  Watch: 'border-yellow-500/40 bg-yellow-500/10 text-amber-700 dark:text-yellow-300',
  Warning: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300',
  Critical: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
};

export const ForecastAndSensors: React.FC<ForecastAndSensorsProps> = ({
  forecast,
  weather,
  hasSensor,
  onSimulateSensorTick,
  simulatingTick,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            7-Day Risk Forecast
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Weather source: {weather.source === 'open-meteo' ? 'Open-Meteo Live' : 'Regional Rajasthan Fallback'} ·
            Air Temp {weather.air_temp}°C · Humidity {weather.humidity}% · ET0 {weather.et0} mm/day
            {!hasSensor && ' · Soil inputs: Virtual Estimate'}
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onSimulateSensorTick}
          disabled={simulatingTick}
        >
          <Activity className="h-4 w-4" aria-hidden="true" />
          <span>{simulatingTick ? 'Sending reading...' : 'Send Simulated Sensor Reading'}</span>
        </Button>
      </div>

      {/* 7-day strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {forecast.map((day) => (
          <div
            key={day.dayIndex}
            className={`rounded-xl border p-2.5 text-center ${LEVEL_BORDER[day.level]}`}
          >
            <div className="text-xs font-medium">{day.dayLabelHi}</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums">{day.score}</div>
            <div className="text-[11px] font-medium">{day.levelHi}</div>
            <div className="mt-1 font-mono text-[11px] opacity-80 tabular-nums">
              {day.projected_soil_temp}°C · {day.projected_soil_moist}%
            </div>
          </div>
        ))}
      </div>

      {/* Projected 7-Day Risk Trajectory */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <CloudSun className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <span>Projected 7-Day Risk Trajectory (0–100)</span>
        </div>
        <div className="h-[200px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={forecast}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="dayLabelHi" tick={{ fontSize: 11 }} stroke="#94a3b8" />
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
              <Area
                type="monotone"
                dataKey="score"
                name="Risk Score"
                stroke="#f97316"
                fill="#f97316"
                fillOpacity={0.22}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
