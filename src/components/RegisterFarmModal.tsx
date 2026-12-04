import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { SOIL_TYPE_LABELS_HI, STAGE_LABELS_HI } from '@/src/lib/riskEngine';
import type { CropStage, FarmSummary, SoilType } from '@/src/lib/types';

interface RegisterFarmModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (summary: FarmSummary) => void;
}

const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  Nagaur: { lat: 27.18, lng: 73.72 },
  Jodhpur: { lat: 26.55, lng: 72.85 },
  Barmer: { lat: 25.78, lng: 72.18 },
  Jalore: { lat: 25.12, lng: 72.35 },
  Bikaner: { lat: 28.01, lng: 73.31 },
};

export const RegisterFarmModal: React.FC<RegisterFarmModalProps> = ({
  open,
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState('');
  const [farmerName, setFarmerName] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('Nagaur');
  const [soilType, setSoilType] = useState<SoilType>('sandy_loam');
  const [areaHa, setAreaHa] = useState('2.0');
  const [hasSensor, setHasSensor] = useState(false);
  const [variety, setVariety] = useState('GC-4');
  const [stage, setStage] = useState<CropStage>('seedling');
  const [priorYears, setPriorYears] = useState('2');
  const [pastWilt, setPastWilt] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || farmerName.trim().length < 2 || village.trim().length < 2) {
      setError('Please enter a valid plot name, farmer name, and village.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const baseCoord = DISTRICT_COORDS[district] ?? { lat: 26.8, lng: 73.2 };
      const jitterLat = Number((baseCoord.lat + (Math.random() - 0.5) * 0.25).toFixed(4));
      const jitterLng = Number((baseCoord.lng + (Math.random() - 0.5) * 0.25).toFixed(4));

      const res = await fetch('/api/farms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          farmer_name: farmerName.trim(),
          village: village.trim(),
          district,
          soil_type: soilType,
          area_ha: Number(areaHa) || 2.0,
          lat: jitterLat,
          lng: jitterLng,
          has_sensor: hasSensor,
          variety: variety.trim() || 'GC-4',
          stage,
          prior_cumin_years: Number(priorYears) || 0,
          past_wilt_observed: pastWilt,
        }),
      });
      if (!res.ok) {
        setError('Unable to register farm. Please verify your entries and try again.');
        return;
      }
      const created = (await res.json()) as FarmSummary;
      setName('');
      setFarmerName('');
      setVillage('');
      onCreated(created);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-farm-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 id="register-farm-title" className="text-lg font-bold">
            Register New Cumin Farm
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rf-name" className="block text-xs font-medium">Farm / Plot Name</label>
              <input
                id="rf-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., West Cumin Plot"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label htmlFor="rf-farmer" className="block text-xs font-medium">Farmer Name</label>
              <input
                id="rf-farmer"
                type="text"
                value={farmerName}
                onChange={(e) => setFarmerName(e.target.value)}
                placeholder="e.g., Suresh Choudhary"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label htmlFor="rf-village" className="block text-xs font-medium">Village</label>
              <input
                id="rf-village"
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="e.g., Merta"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label htmlFor="rf-district" className="block text-xs font-medium">District</label>
              <select
                id="rf-district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {Object.keys(DISTRICT_COORDS).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rf-soil" className="block text-xs font-medium">Soil Type</label>
              <select
                id="rf-soil"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value as SoilType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {(Object.keys(SOIL_TYPE_LABELS_HI) as SoilType[]).map((st) => (
                  <option key={st} value={st}>{SOIL_TYPE_LABELS_HI[st]}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rf-stage" className="block text-xs font-medium">Current Crop Stage</label>
              <select
                id="rf-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as CropStage)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {(Object.keys(STAGE_LABELS_HI) as CropStage[]).map((st) => (
                  <option key={st} value={st}>{STAGE_LABELS_HI[st]}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rf-area" className="block text-xs font-medium">Area (Hectares)</label>
              <input
                id="rf-area"
                type="number"
                step="0.1"
                min="0.2"
                value={areaHa}
                onChange={(e) => setAreaHa(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <label htmlFor="rf-years" className="block text-xs font-medium">Consecutive Cumin Years</label>
              <input
                id="rf-years"
                type="number"
                min="0"
                max="10"
                value={priorYears}
                onChange={(e) => setPriorYears(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rf-variety" className="block text-xs font-medium">Cumin Variety</label>
            <input
              id="rf-variety"
              type="text"
              value={variety}
              onChange={(e) => setVariety(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={hasSensor}
                onChange={(e) => setHasSensor(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              <span>Plot has an ESP32 soil sensor node (otherwise uses Virtual Sensing)</span>
            </label>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={pastWilt}
                onChange={(e) => setPastWilt(e.target.checked)}
                className="h-4 w-4 rounded accent-red-500"
              />
              <span>Wilt was observed on this plot in a prior season</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Registering...' : 'Save Farm'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
