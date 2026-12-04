import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Download, MapPin } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { RiskLevel } from '@/src/lib/types';

interface HeatmapData {
  districts: string[];
  clusters: Array<{
    district: string;
    farmCount: number;
    highRiskCount: number;
    avgRiskScore: number;
    isOutbreakCluster: boolean;
    villages: string[];
    centroid: { lat: number; lng: number };
  }>;
  points: Array<{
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
  }>;
  alerts: Array<{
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
  }>;
}

const RISK_HEX: Record<RiskLevel, string> = {
  Safe: '#10b981',
  Watch: '#eab308',
  Warning: '#f97316',
  Critical: '#ef4444',
};

export const OfficerDashboard: React.FC = () => {
  const [district, setDistrict] = useState<string>('ALL');
  const [data, setData] = useState<HeatmapData | null>(null);
  const [loading, setLoading] = useState(true);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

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

    data.clusters.forEach((c) => {
      L.circle([c.centroid.lat, c.centroid.lng], {
        radius: c.isOutbreakCluster ? 28000 : 18000,
        color: c.isOutbreakCluster ? '#ef4444' : '#eab308',
        weight: c.isOutbreakCluster ? 2 : 1,
        fillColor: c.isOutbreakCluster ? '#ef4444' : '#eab308',
        fillOpacity: c.isOutbreakCluster ? 0.22 : 0.1,
      })
        .bindPopup(
          `<strong>District: ${c.district}</strong><br/>Average Risk: ${c.avgRiskScore}/100<br/>High-Risk Plots: ${c.highRiskCount}/${c.farmCount}<br/>Villages: ${c.villages.join(', ')}`,
        )
        .addTo(layer);
    });

    data.points.forEach((p) => {
      L.circleMarker([p.lat, p.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 1.5,
        fillColor: RISK_HEX[p.level],
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<strong>${p.anonymized_plot_code}</strong> (${p.village}, ${p.district})<br/>Risk: ${p.score}/100 (${p.levelHi})<br/>${p.top_reason_hi}`,
        )
        .addTo(layer);
    });

    if (data.points.length > 0 && mapRef.current) {
      const bounds = L.latLngBounds(data.points.map((p) => [p.lat, p.lng]));
      mapRef.current.fitBounds(bounds, { padding: [36, 36], maxZoom: 8 });
    }
  }, [data]);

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
    const rows = data.points.map((p) => [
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Extension Officer / KVK Outbreak Heatmap
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Opt-in plot telemetry is anonymized by plot code on the district cluster map for farmer privacy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="officer-district-select" className="sr-only">
            Select District
          </label>
          <select
            id="officer-district-select"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="ALL">All Districts (Rajasthan Belt)</option>
            {(data?.districts ?? []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <Button type="button" size="sm" variant="outline" onClick={exportCsv} disabled={!data}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(data?.clusters ?? []).map((c) => (
          <div
            key={c.district}
            className={`rounded-2xl border p-4 ${
              c.isOutbreakCluster
                ? 'border-red-500/40 bg-red-500/10'
                : 'border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/70'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                <MapPin className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                {c.district}
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                Avg {c.avgRiskScore}/100
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              {c.isOutbreakCluster ? 'Active Outbreak Cluster · Priority KVK Outreach' : 'Routine Monitoring Zone'}
            </div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              High-risk plots: {c.highRiskCount}/{c.farmCount} · Villages: {c.villages.join(', ')}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div
          ref={mapContainerRef}
          data-testid="officer-heatmap-map"
          className="h-[340px] w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
        />
        {loading && (
          <p className="mt-2 text-xs text-slate-500">Loading heatmap data...</p>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Regional Alert Log
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Village / District</th>
                <th className="py-2 pr-3 font-medium">Level</th>
                <th className="py-2 pr-3 font-medium">Channel</th>
                <th className="py-2 pr-3 font-medium">Message</th>
                <th className="py-2 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {(data?.alerts ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-500">
                    No active alerts in the selected district.
                  </td>
                </tr>
              ) : (
                (data?.alerts ?? []).map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      {a.village}, {a.district}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {a.level}
                    </td>
                    <td className="py-2.5 pr-3">{a.channel}</td>
                    <td className="py-2.5 pr-3 max-w-md text-slate-600 dark:text-slate-300">
                      {a.message}
                    </td>
                    <td className="py-2.5 text-right font-medium">
                      {a.acknowledged ? 'Acknowledged' : 'Pending'}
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
