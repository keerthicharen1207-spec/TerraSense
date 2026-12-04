import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { FarmSummary, RiskLevel } from '@/src/lib/types';

interface FarmMapProps {
  farms: FarmSummary[];
  selectedFarmId: string;
  onSelectFarm: (farmId: string) => void;
}

const RISK_HEX: Record<RiskLevel, string> = {
  Safe: '#10b981',
  Watch: '#eab308',
  Warning: '#f97316',
  Critical: '#ef4444',
};

export const FarmMap: React.FC<FarmMapProps> = ({
  farms,
  selectedFarmId,
  onSelectFarm,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [26.45, 72.75],
      zoom: 7,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 16,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    farms.forEach((summary) => {
      const { farm, latestRisk, latestReading } = summary;
      const color = RISK_HEX[latestRisk.level];
      const isSelected = farm.id === selectedFarmId;

      const marker = L.circleMarker([farm.geom.lat, farm.geom.lng], {
        radius: isSelected ? 12 : 9,
        color: isSelected ? '#ffffff' : color,
        weight: isSelected ? 3 : 2,
        dashArray: farm.has_sensor ? undefined : '4 3',
        fillColor: color,
        fillOpacity: 0.85,
      });

      const modeText = farm.has_sensor
        ? 'ESP32 Live Sensor'
        : 'Estimated (Virtual Sensing)';

      marker.bindPopup(
        `<div style="min-width:190px;font-family:sans-serif">
          <div style="font-weight:700;margin-bottom:4px">${farm.name}</div>
          <div style="font-size:12px;opacity:0.85">${farm.village}, ${farm.district}</div>
          <div style="font-size:12px;margin-top:6px">Risk: <strong>${latestRisk.score}/100 (${latestRisk.levelHi})</strong></div>
          <div style="font-size:11px;margin-top:2px">Moisture ${latestReading.soil_moist}% · Temp ${latestReading.soil_temp}°C</div>
          <div style="font-size:11px;opacity:0.75;margin-top:2px">${modeText}</div>
        </div>`,
      );

      marker.on('click', () => onSelectFarm(farm.id));
      marker.addTo(group);
    });

    if (farms.length > 0) {
      const bounds = L.latLngBounds(farms.map((f) => [f.farm.geom.lat, f.farm.geom.lng]));
      map.fitBounds(bounds, { padding: [34, 34], maxZoom: 8 });
    }
  }, [farms, selectedFarmId, onSelectFarm]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Rajasthan Cumin Belt Map
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {farms.length} farms · Color shows wilt risk · Dashed ring = no-hardware virtual sensing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Safe
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-yellow-500" />
            Watch
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
            Warning
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
            Critical
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        data-testid="farm-leaflet-map"
        className="h-[290px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950"
      />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="list" aria-label="Registered farms list">
        {farms.map((s) => {
          const active = s.farm.id === selectedFarmId;
          const levelColor =
            s.latestRisk.level === 'Critical'
              ? 'text-red-600 dark:text-red-400'
              : s.latestRisk.level === 'Warning'
                ? 'text-orange-600 dark:text-orange-400'
                : s.latestRisk.level === 'Watch'
                  ? 'text-amber-600 dark:text-yellow-400'
                  : 'text-emerald-600 dark:text-emerald-400';

          return (
            <button
              key={s.farm.id}
              type="button"
              onClick={() => onSelectFarm(s.farm.id)}
              aria-pressed={active}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors min-h-[44px] ${
                active
                  ? 'border-emerald-500 bg-emerald-500/10 text-slate-900 dark:text-white'
                  : 'border-slate-200 bg-white/60 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-200 dark:hover:bg-slate-800/70'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{s.farm.name}</div>
                <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {s.farm.village}, {s.farm.district} · {s.farm.has_sensor ? 'Sensor' : 'Virtual Estimate'}
                </div>
              </div>
              <div className={`shrink-0 text-right font-mono text-sm font-semibold tabular-nums ${levelColor}`}>
                <div>{s.latestRisk.score}/100</div>
                <div className="font-sans text-[11px] font-medium">{s.latestRisk.levelHi}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
