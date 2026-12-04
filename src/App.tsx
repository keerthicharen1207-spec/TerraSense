import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Map as MapIcon,
  MessageSquare,
  Plus,
  ShieldAlert,
  Sliders,
  Sprout,
  WifiOff,
} from 'lucide-react';
import { ActionAdvisoryCard } from '@/src/components/ActionAdvisoryCard';
import { AdvisoryAndTriage } from '@/src/components/AdvisoryAndTriage';
import { FarmHistoryAndFeedback } from '@/src/components/FarmHistoryAndFeedback';
import { FarmMap } from '@/src/components/FarmMap';
import { ForecastAndSensors } from '@/src/components/ForecastAndSensors';
import { OfficerDashboard } from '@/src/components/OfficerDashboard';
import { RegisterFarmModal } from '@/src/components/RegisterFarmModal';
import { RiskGauge } from '@/src/components/RiskGauge';
import { ShapBreakdown } from '@/src/components/ShapBreakdown';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { WhatIfSimulator } from '@/src/components/WhatIfSimulator';
import { useOnlineStatus, usePWAInstall } from '@/src/hooks/usePWA';
import { SOIL_TYPE_LABELS_HI, STAGE_LABELS_HI } from '@/src/lib/riskEngine';
import type { ActionRecord, FarmSummary, WeatherData } from '@/src/lib/types';

type ActiveTab = 'farmer' | 'simulator' | 'officer' | 'advisory';

const CACHE_KEY = 'terrasense_farms_cache_v2_en';

export default function App() {
  const [farms, setFarms] = useState<FarmSummary[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('farm-1');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('farmer');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState<boolean>(false);
  const [simulatingTick, setSimulatingTick] = useState<boolean>(false);
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const loadFarms = useCallback(async () => {
    try {
      const res = await fetch('/api/farms');
      if (!res.ok) throw new Error('API error');
      const data = (await res.json()) as { farms: FarmSummary[] };
      setFarms(data.farms);
      setErrorMsg(null);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data.farms));
      } catch {
        // Ignore storage quota errors
      }
      if (data.farms.length > 0 && !data.farms.some((f) => f.farm.id === selectedFarmId)) {
        setSelectedFarmId(data.farms[0].farm.id);
      }
    } catch {
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as FarmSummary[];
          setFarms(parsed);
          setErrorMsg('Showing cached field data in offline mode.');
        } else {
          setErrorMsg('Unable to load farm data from the server.');
        }
      } catch {
        setErrorMsg('Unable to load farm data from the server.');
      }
    } finally {
      setLoading(false);
    }
  }, [selectedFarmId]);

  const loadReadings = useCallback(async (farmId: string) => {
    try {
      const res = await fetch(`/api/farms/${farmId}/readings`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        weather?: WeatherData;
      };
      if (data.weather) setWeather(data.weather);
    } catch {
      // Keep existing weather when offline
    }
  }, []);

  useEffect(() => {
    void loadFarms();
  }, [loadFarms]);

  useEffect(() => {
    if (selectedFarmId) {
      void loadReadings(selectedFarmId);
    }
  }, [selectedFarmId, loadReadings]);

  const selectedSummary = useMemo(
    () => farms.find((f) => f.farm.id === selectedFarmId) ?? farms[0] ?? null,
    [farms, selectedFarmId],
  );

  const handleSimulateSensorTick = useCallback(async () => {
    setSimulatingTick(true);
    try {
      const targetId = selectedSummary?.farm.has_sensor
        ? selectedSummary.farm.id
        : 'farm-3';
      const res = await fetch('/api/simulator/tick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ farm_id: targetId }),
      });
      if (res.ok) {
        await loadFarms();
        await loadReadings(selectedFarmId);
      }
    } finally {
      setSimulatingTick(false);
    }
  }, [selectedSummary, selectedFarmId, loadFarms, loadReadings]);

  const handleAcknowledgeAlert = async (
    alertId: string,
    actionType?: ActionRecord['type'],
  ) => {
    const res = await fetch('/api/alerts/ack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alert_id: alertId, action_type: actionType }),
    });
    if (res.ok) {
      await loadFarms();
    }
  };

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('farmer');
            }}
            className="font-display text-xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0"
          >
            TerraSense
          </a>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Primary Navigation"
          >
            {(
              [
                ['farmer', 'Farmer View'],
                ['simulator', 'What-If Simulator'],
                ['officer', 'Officer Heatmap'],
                ['advisory', 'Advisory & Triage'],
              ] as Array<[ActiveTab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                  activeTab === tabKey
                    ? 'border-b-2 border-emerald-500 font-semibold text-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <Button type="button" size="sm" onClick={() => setRegisterOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Farm</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 pb-24 sm:px-6 md:pb-8">
        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Offline Mode — Displaying cached farm and risk forecast data.</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
            {errorMsg}
          </div>
        )}

        {/* Workspace Toolbar */}
        <section
          aria-label="Field and System Controls"
          className="rounded-2xl border border-slate-800 bg-slate-900/75 px-5 py-4"
        >
          {selectedSummary ? (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
              {/* Left: Regional context, location, soil type & crop stage */}
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium tracking-wide text-emerald-400">
                  Cumin Wilt Early Warning (Rajasthan)
                </p>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                    {selectedSummary.farm.village}, {selectedSummary.farm.district}
                  </h1>
                  <span className="text-xs text-slate-400">
                    {SOIL_TYPE_LABELS_HI[selectedSummary.farm.soil_type]}
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    {STAGE_LABELS_HI[selectedSummary.cycle.stage]}
                  </span>
                </div>
              </div>

              {/* Right: 3-column tabular soil telemetry + optional PWA action */}
              <div className="flex flex-col gap-4 border-t border-slate-800 pt-3 sm:flex-row sm:items-center sm:justify-between lg:border-t-0 lg:pt-0 lg:gap-6">
                <dl className="grid grid-cols-3 divide-x divide-slate-800">
                  <div className="pr-4 sm:px-5 sm:first:pl-0">
                    <dt className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                      Soil Moisture
                    </dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-sky-400 sm:text-lg">
                      {selectedSummary.latestReading.soil_moist}%
                    </dd>
                  </div>

                  <div className="px-4 sm:px-5">
                    <dt className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                      Soil Temp
                    </dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-amber-400 sm:text-lg">
                      {selectedSummary.latestReading.soil_temp}°C
                    </dd>
                  </div>

                  <div className="pl-4 sm:px-5 sm:last:pr-0">
                    <dt className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                      Soil EC
                    </dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-400 sm:text-lg">
                      {selectedSummary.latestReading.ec}{' '}
                      <span className="text-xs font-normal text-slate-400">dS/m</span>
                    </dd>
                  </div>
                </dl>

                {!isInstalled && (isInstallable || isIOS) && (
                  <div className="flex shrink-0 items-center gap-2 lg:border-l lg:border-slate-800 lg:pl-5">
                    {isInstallable && (
                      <Button type="button" size="sm" variant="secondary" onClick={install}>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Install PWA</span>
                      </Button>
                    )}

                    {!isInstallable && isIOS && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setShowIOSGuide(true)}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Install on iOS</span>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400">Loading farm telemetry...</div>
          )}
        </section>

        {loading && !selectedSummary ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-900 lg:col-span-7" />
            <div className="h-96 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-900 lg:col-span-5" />
          </div>
        ) : activeTab === 'officer' ? (
          <OfficerDashboard />
        ) : !selectedSummary ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-sm text-slate-500">No farms registered yet.</p>
              <Button className="mt-4" onClick={() => setRegisterOpen(true)}>
                Add First Farm
              </Button>
            </CardContent>
          </Card>
        ) : activeTab === 'simulator' ? (
          <WhatIfSimulator summary={selectedSummary} />
        ) : activeTab === 'advisory' ? (
          <AdvisoryAndTriage summary={selectedSummary} />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardContent className="p-5">
                  <FarmMap
                    farms={farms}
                    selectedFarmId={selectedSummary.farm.id}
                    onSelectFarm={(id) => setSelectedFarmId(id)}
                  />
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <RiskGauge
                    risk={selectedSummary.latestRisk}
                    farmName={selectedSummary.farm.name}
                    hasSensor={selectedSummary.farm.has_sensor}
                  />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-5">
                <ActionAdvisoryCard
                  farmName={selectedSummary.farm.name}
                  risk={selectedSummary.latestRisk}
                  alerts={selectedSummary.alerts}
                  onAcknowledgeAlert={handleAcknowledgeAlert}
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <ForecastAndSensors
                  forecast={selectedSummary.latestRisk.forecast_json}
                  weather={weather ?? selectedSummary.latestWeather}
                  hasSensor={selectedSummary.farm.has_sensor}
                  onSimulateSensorTick={handleSimulateSensorTick}
                  simulatingTick={simulatingTick}
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <ShapBreakdown factors={selectedSummary.latestRisk.shap_json} />
              </CardContent>
            </Card>

            <FarmHistoryAndFeedback
              summary={selectedSummary}
              onRefresh={async () => {
                await loadFarms();
                await loadReadings(selectedSummary.farm.id);
              }}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95 md:hidden"
      >
        {(
          [
            ['farmer', 'Dashboard', Sprout],
            ['simulator', 'Simulator', Sliders],
            ['officer', 'Heatmap', MapIcon],
            ['advisory', 'Advisory', MessageSquare],
          ] as Array<[ActiveTab, string, typeof Sprout]>
        ).map(([key, label, Icon]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <RegisterFarmModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onCreated={(created) => {
          setFarms((prev) => [...prev, created]);
          setSelectedFarmId(created.farm.id);
          setActiveTab('farmer');
        }}
      />

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4 text-emerald-500" />
              <span>Install TerraSense on iPhone / iPad</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              1. Tap the <strong>Share</strong> button in Safari.<br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </p>
            <Button className="mt-4 w-full" onClick={() => setShowIOSGuide(false)}>
              Got it
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
