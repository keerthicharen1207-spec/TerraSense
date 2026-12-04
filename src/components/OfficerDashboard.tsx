import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { STAGE_LABELS_HI } from '@/src/lib/riskEngine';
import type { CropStage, RiskLevel } from '@/src/lib/types';

interface HeatmapCluster {
  district: string;
  farmCount: number;
  highRiskCount: number;
  avgRiskScore: number;
  isOutbreakCluster: boolean;
  villages: string[];
  centroid: { lat: number; lng: number };
}

interface HeatmapPoint {
  farm_id: string;
  anonymized_plot_code: string;
  village: string;
  district: string;
  lat: number;
  lng: number;
  score: number;
  level: RiskLevel;
  levelHi: string;
  has_sensor: boolean;
  is_virtual_estimate: boolean;
  stage: string;
  top_reason_hi: string;
}

interface HeatmapAlert {
  id: string;
  farm_id: string;
  farm_name: string;
  village: string;
  district: string;
  channel: string;
  message: string;
  sent_at: string;
  acknowledged: boolean;
  level: RiskLevel;
}

interface HeatmapData {
  districts: string[];
  clusters: HeatmapCluster[];
  points: HeatmapPoint[];
  alerts: HeatmapAlert[];
  feedbackCount?: number;
}

type RiskFilter = 'ALL' | 'HIGH' | 'WATCH' | 'SAFE';

const RISK_HEX: Record<RiskLevel, string> = {
  Safe: '#10b981',
  Watch: '#eab308',
  Warning: '#f97316',
  Critical: '#ef4444',
};

const RISK_TEXT: Record<RiskLevel, string> = {
  Safe: 'text-emerald-600 dark:text-emerald-400',
  Watch: 'text-amber-600 dark:text-yellow-400',
  Warning: 'text-orange-600 dark:text-orange-400',
  Critical: 'text-red-600 dark:text-red-400',
};

const RISK_BAR: Record<RiskLevel, string> = {
  Safe: 'bg-emerald-500',
  Watch: 'bg-yellow-500',
  Warning: 'bg-orange-500',
  Critical: 'bg-red-500',
};

function levelForScore(score: number): RiskLevel {
  if (score >= 75) return 'Critical';
  if (score >= 55) return 'Warning';
  if (score >= 30) return 'Watch';
  return 'Safe';
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const OfficerDashboard: React.FC = () => {
  const [district, setDistrict] = useState<string>('ALL');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyPendingAlerts, setOnlyPendingAlerts] = useState<boolean>(false);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [data, setData] = useState<HeatmapData | null>(null);
  const [loading, setLoading] = useState(true);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersByPlotRef = useRef<Map<string, L.CircleMarker>>(new Map());

  const loadHeatmap = async (dist: string) => {
    setLoading(true);
    try {
      const q = dist === 'ALL' ? '' : `?district=${encodeURIComponent(dist)}`;
      const res = await fetch(`/api/officer/heatmap${q}`);
      if (res.ok) {
        const json = (await res.json()) as HeatmapData;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHeatmap(district);
  }, [district]);

  const filteredPoints = useMemo(() => {
    const pts = data?.points ?? [];
    const q = searchQuery.trim().toLowerCase();
    return pts
      .filter((p) => {
        if (riskFilter === 'HIGH' && p.level !== 'Warning' && p.level !== 'Critical') return false;
        if (riskFilter === 'WATCH' && p.level !== 'Watch') return false;
        if (riskFilter === 'SAFE' && p.level !== 'Safe') return false;
        if (
          q &&
          !p.anonymized_plot_code.toLowerCase().includes(q) &&
          !p.village.toLowerCase().includes(q) &&
          !p.district.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.score - a.score);
  }, [data?.points, riskFilter, searchQuery]);

  const filteredAlerts = useMemo(() => {
    const list = data?.alerts ?? [];
    return list.filter((a) => {
      if (district !== 'ALL' && a.district !== district) return false;
      if (onlyPendingAlerts && a.acknowledged) return false;
      return true;
    });
  }, [data?.alerts, district, onlyPendingAlerts]);

  const summaryMetrics = useMemo(() => {
    const pts = data?.points ?? [];
    const clusters = data?.clusters ?? [];
    const alerts = data?.alerts ?? [];
    const sensorCount = pts.filter((p) => p.has_sensor).length;
    const virtualCount = pts.length - sensorCount;
    const highRiskCount = pts.filter((p) => p.level === 'Warning' || p.level === 'Critical').length;
    const outbreakClusters = clusters.filter((c) => c.isOutbreakCluster);
    const pendingAlerts = alerts.filter((a) => !a.acknowledged).length;
    const avgScore =
      pts.length > 0 ? Math.round(pts.reduce((acc, p) => acc + p.score, 0) / pts.length) : 0;

    return {
      totalPlots: pts.length,
      sensorCount,
      virtualCount,
      highRiskCount,
      highRiskPct: pts.length > 0 ? Math.round((highRiskCount / pts.length) * 100) : 0,
      outbreakCount: outbreakClusters.length,
      outbreakNames: outbreakClusters.map((c) => c.district).join(', ') || 'None active',
      pendingAlerts,
      totalAlerts: alerts.length,
      avgScore,
    };
  }, [data]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [26.45, 72.75],
      zoom: 7,
      attributionControl: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 15,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || !data) return;
    layer.clearLayers();
    markersByPlotRef.current.clear();

    data.clusters.forEach((c) => {
      L.circle([c.centroid.lat, c.centroid.lng], {
        radius: c.isOutbreakCluster ? 30000 : 19000,
        color: c.isOutbreakCluster ? '#ef4444' : '#eab308',
        weight: c.isOutbreakCluster ? 2 : 1,
        dashArray: c.isOutbreakCluster ? undefined : '4 4',
        fillColor: c.isOutbreakCluster ? '#ef4444' : '#eab308',
        fillOpacity: c.isOutbreakCluster ? 0.2 : 0.08,
      })
        .bindPopup(
          `<div style="min-width:190px;font-family:sans-serif">
            <div style="font-weight:700;margin-bottom:4px">${c.district} District Cluster</div>
            <div style="font-size:12px">Avg Risk: <strong>${c.avgRiskScore}/100</strong></div>
            <div style="font-size:12px">High-Risk Plots: ${c.highRiskCount} of ${c.farmCount}</div>
            <div style="font-size:11px;opacity:0.8;margin-top:4px">Villages: ${c.villages.join(', ')}</div>
          </div>`,
        )
        .addTo(layer);
    });

    filteredPoints.forEach((p) => {
      const isFocused = selectedPlotId === p.farm_id;
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: isFocused ? 11 : 8,
        color: isFocused ? '#ffffff' : '#0f172a',
        weight: isFocused ? 3 : 1.5,
        dashArray: p.has_sensor ? undefined : '3 2',
        fillColor: RISK_HEX[p.level],
        fillOpacity: 0.92,
      });

      const stageLabel = STAGE_LABELS_HI[p.stage as CropStage] ?? p.stage;
      marker.bindPopup(
        `<div style="min-width:210px;font-family:sans-serif">
          <div style="font-weight:700;margin-bottom:2px">${p.anonymized_plot_code}</div>
          <div style="font-size:12px;opacity:0.85">${p.village}, ${p.district}</div>
          <div style="font-size:12px;margin-top:6px">Risk: <strong>${p.score}/100 (${p.levelHi})</strong></div>
          <div style="font-size:11px;margin-top:2px">Stage: ${stageLabel} · ${p.has_sensor ? 'ESP32 Sensor' : 'Virtual Estimate'}</div>
          <div style="font-size:11px;opacity:0.85;margin-top:4px">${p.top_reason_hi}</div>
        </div>`,
      );

      marker.on('click', () => setSelectedPlotId(p.farm_id));
      marker.addTo(layer);
      markersByPlotRef.current.set(p.farm_id, marker);
    });

    if (filteredPoints.length > 0 && mapRef.current && !selectedPlotId) {
      const bounds = L.latLngBounds(filteredPoints.map((p) => [p.lat, p.lng]));
      mapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 8 });
    }
  }, [data, filteredPoints, selectedPlotId]);

  const focusPlotOnMap = (plot: HeatmapPoint) => {
    setSelectedPlotId(plot.farm_id);
    if (mapRef.current) {
      mapRef.current.setView([plot.lat, plot.lng], 9, { animate: true });
    }
    const marker = markersByPlotRef.current.get(plot.farm_id);
    if (marker) {
      marker.openPopup();
    }
  };

  const exportCsv = () => {
    if (!data) return;
    const headers = [
      'PlotCode',
      'Village',
      'District',
      'RiskScore',
      'RiskLevel',
      'SensingMode',
      'TopReason',
    ];
    const rows = filteredPoints.map((p) => [
      p.anonymized_plot_code,
      p.village,
      p.district,
      String(p.score),
      p.level,
      p.has_sensor ? 'ESP32' : 'Virtual',
      `"${p.top_reason_hi.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terrasense-officer-heatmap-${district}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Extension Officer Outbreak Heatmap
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Anonymized plot risk distribution and cluster surveillance across the Rajasthan cumin belt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="officer-district-select" className="sr-only">
            Select District
          </label>
          <select
            id="officer-district-select"
            value={district}
            onChange={(e) => {
              setSelectedPlotId(null);
              setDistrict(e.target.value);
            }}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="ALL">All Districts</option>
            {(data?.districts ?? []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={exportCsv}
            disabled={!data || filteredPoints.length === 0}
            className="whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Regional Summary KPI Strip */}
      <section
        aria-label="Regional Summary Metrics"
        className="grid grid-cols-2 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white/85 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/75 sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Monitored Plots
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summaryMetrics.totalPlots}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summaryMetrics.sensorCount} live sensor · {summaryMetrics.virtualCount} virtual
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            High-Risk Plots
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-orange-600 dark:text-orange-400">
              {summaryMetrics.highRiskCount}
            </span>
            <span className="font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
              ({summaryMetrics.highRiskPct}%)
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Warning or Critical tier
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Outbreak Clusters
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              summaryMetrics.outbreakCount > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {summaryMetrics.outbreakCount}
          </div>
          <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {summaryMetrics.outbreakNames}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Pending Alerts
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-yellow-400">
              {summaryMetrics.pendingAlerts}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              of {summaryMetrics.totalAlerts}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Belt average: {summaryMetrics.avgScore}/100
          </div>
        </div>
      </section>

      {/* District Cluster Selector Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(data?.clusters ?? []).map((c) => {
          const clusterLevel = levelForScore(c.avgRiskScore);
          const isSelectedDistrict = district === c.district;
          return (
            <button
              key={c.district}
              type="button"
              onClick={() => {
                setSelectedPlotId(null);
                setDistrict((prev) => (prev === c.district ? 'ALL' : c.district));
              }}
              aria-pressed={isSelectedDistrict}
              className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                isSelectedDistrict
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : c.isOutbreakCluster
                    ? 'border-red-500/35 bg-red-500/5 hover:border-red-500/60'
                    : 'border-slate-200 bg-white/85 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex w-full items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <MapPin
                      className={`h-4 w-4 shrink-0 ${
                        c.isOutbreakCluster ? 'text-red-500' : 'text-emerald-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{c.district}</span>
                  </div>
                  <div
                    className={`mt-1 text-xs font-medium ${
                      c.isOutbreakCluster
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {c.isOutbreakCluster ? 'Outbreak Cluster' : 'Routine Monitoring'}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className={`font-mono text-xl font-bold leading-none tabular-nums ${RISK_TEXT[clusterLevel]}`}>
                    {c.avgRiskScore}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">avg /100</div>
                </div>
              </div>

              <div className="mt-3 w-full">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${RISK_BAR[clusterLevel]}`}
                    style={{ width: `${Math.max(4, Math.min(100, c.avgRiskScore))}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono tabular-nums">
                    {c.highRiskCount}/{c.farmCount} high-risk
                  </span>
                  <span className="truncate text-slate-500 dark:text-slate-400">
                    {c.villages.join(', ')}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Interactive Map + Plot Risk Directory */}
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        {/* Map Panel */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/75 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                District Cluster & Plot Risk Map
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Solid circle = live sensor · Dashed border = virtual estimate · Shaded ring = cluster zone
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Safe
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-yellow-500" aria-hidden="true" />
                Watch
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" aria-hidden="true" />
                Warning
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden="true" />
                Critical
              </span>
            </div>
          </div>

          <div
            ref={mapContainerRef}
            data-testid="officer-heatmap-map"
            className="h-[380px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950 lg:h-[420px]"
          />

          <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {loading
                ? 'Refreshing heatmap data...'
                : `Showing ${filteredPoints.length} anonymized plot${filteredPoints.length === 1 ? '' : 's'}`}
            </span>
            {selectedPlotId && (
              <button
                type="button"
                onClick={() => setSelectedPlotId(null)}
                className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Reset map zoom
              </button>
            )}
          </div>
        </div>

        {/* Plot Risk Directory Panel */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/75 lg:col-span-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Plot Risk Ranking
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {filteredPoints.length} plots
              </span>
            </div>

            {/* Segmented Risk Filter */}
            <div
              className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950"
              role="group"
              aria-label="Filter plots by risk tier"
            >
              {(
                [
                  ['ALL', 'All'],
                  ['HIGH', 'High Risk'],
                  ['WATCH', 'Watch'],
                  ['SAFE', 'Safe'],
                ] as Array<[RiskFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedPlotId(null);
                    setRiskFilter(key);
                  }}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    riskFilter === key
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search plot code or village..."
                aria-label="Search plot code or village"
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Scrollable Plot Rows */}
          <div className="mt-3 flex-1 divide-y divide-slate-200/80 overflow-y-auto pr-1 dark:divide-slate-800/80 max-h-[340px]">
            {loading && !data ? (
              <div className="space-y-3 py-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-14 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800/70"
                  />
                ))}
              </div>
            ) : filteredPoints.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No plots match the selected filter.
              </div>
            ) : (
              filteredPoints.map((p) => {
                const isSelected = selectedPlotId === p.farm_id;
                const stageLabel = STAGE_LABELS_HI[p.stage as CropStage] ?? p.stage;
                return (
                  <button
                    key={p.farm_id}
                    type="button"
                    onClick={() => focusPlotOnMap(p)}
                    className={`flex w-full items-start justify-between gap-3 rounded-lg px-2.5 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-emerald-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                          {p.anonymized_plot_code}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          · {p.village}, {p.district}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {stageLabel} · {p.has_sensor ? 'ESP32 Sensor' : 'Virtual Estimate'}
                      </div>
                      <p className="line-clamp-1 text-xs text-slate-600 dark:text-slate-300">
                        {p.top_reason_hi}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className={`font-mono text-lg font-bold leading-none tabular-nums ${RISK_TEXT[p.level]}`}>
                        {p.score}
                      </div>
                      <div className={`mt-1 text-[11px] font-semibold ${RISK_TEXT[p.level]}`}>
                        {p.levelHi}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Regional Alert Log */}
      <div className="rounded-2xl border border-slate-200 bg-white/85 p-4 dark:border-slate-800 dark:bg-slate-900/75">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Regional Alert Log
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automated field warnings dispatched to farmers and extension officers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setOnlyPendingAlerts((v) => !v)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              onlyPendingAlerts
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            {onlyPendingAlerts ? 'Showing Pending Only' : 'Show Pending Only'}
          </button>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Plot & Location</th>
                <th className="py-2.5 pr-4 font-medium">Severity</th>
                <th className="py-2.5 pr-4 font-medium">Channel & Sent</th>
                <th className="py-2.5 pr-4 font-medium">Advisory Message</th>
                <th className="py-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 dark:text-slate-400">
                    No alerts match the current district and status filters.
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                    <td className="py-3 pr-4 align-top">
                      <div className="font-mono font-semibold text-slate-900 dark:text-white">
                        {a.farm_name}
                      </div>
                      <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {a.village}, {a.district}
                      </div>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <span className={`inline-flex items-center gap-1 font-semibold ${RISK_TEXT[a.level]}`}>
                        {a.level === 'Safe' ? (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        {a.level}
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <div className="capitalize text-slate-700 dark:text-slate-200">{a.channel}</div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {formatShortTime(a.sent_at)}
                      </div>
                    </td>
                    <td className="max-w-md py-3 pr-4 align-top leading-relaxed text-slate-600 dark:text-slate-300">
                      {a.message}
                    </td>
                    <td className="py-3 text-right align-top font-medium whitespace-nowrap">
                      {a.acknowledged ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Acknowledged
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
