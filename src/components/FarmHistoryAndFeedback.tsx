import React, { useState } from 'react';
import { Check, History, Plus, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { FarmSummary } from '@/src/lib/types';

interface FarmHistoryAndFeedbackProps {
  summary: FarmSummary;
  onRefresh: () => Promise<void>;
}

export const FarmHistoryAndFeedback: React.FC<FarmHistoryAndFeedbackProps> = ({
  summary,
  onRefresh,
}) => {
  const [season, setSeason] = useState('Rabi 2022-23');
  const [crop, setCrop] = useState('Cumin');
  const [wiltObserved, setWiltObserved] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);

  const [fbNotes, setFbNotes] = useState('');
  const [savingFb, setSavingFb] = useState(false);
  const [fbDoneMsg, setFbDoneMsg] = useState<string | null>(null);

  const handleAddHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!season.trim() || !crop.trim()) return;
    setSavingHistory(true);
    try {
      const res = await fetch(`/api/farms/${summary.farm.id}/history`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          season: season.trim(),
          crop: crop.trim(),
          wilt_observed: wiltObserved,
        }),
      });
      if (res.ok) {
        await onRefresh();
      }
    } finally {
      setSavingHistory(false);
    }
  };

  const handleFeedback = async (diseaseObserved: boolean) => {
    setSavingFb(true);
    setFbDoneMsg(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farm_id: summary.farm.id,
          disease_observed: diseaseObserved,
          notes: fbNotes.trim() || undefined,
        }),
      });
      if (res.ok) {
        setFbNotes('');
        setFbDoneMsg(
          diseaseObserved
            ? 'Wilt observation logged — field memory score has been updated.'
            : 'Healthy crop outcome recorded — logged for future model calibration.',
        );
        await onRefresh();
      }
    } finally {
      setSavingFb(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Crop Rotation History */}
      <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Plot Crop History (Field Memory)
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Repeated cumin cropping and past wilt observations increase soil inoculum load.
        </p>

        <div className="mt-3 space-y-2">
          {summary.history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50"
            >
              <div>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {h.season}
                </span>
                <span className="mx-2 text-slate-400">·</span>
                <span className="text-slate-700 dark:text-slate-300">{h.crop}</span>
              </div>
              <span
                className={`font-medium ${
                  h.wilt_observed
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {h.wilt_observed ? 'Wilt Observed' : 'No Wilt'}
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddHistory} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            aria-label="Season"
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            placeholder="Rabi 2022-23"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <select
            aria-label="Select crop"
            value={crop}
            onChange={(e) => setCrop(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="Cumin">Cumin</option>
            <option value="Mustard">Mustard</option>
            <option value="Pearl Millet">Pearl Millet</option>
            <option value="Isabgol">Isabgol</option>
            <option value="Wheat">Wheat</option>
          </select>
          <Button type="submit" size="sm" variant="outline" disabled={savingHistory}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add History</span>
          </Button>
          <label className="col-span-full flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={wiltObserved}
              onChange={(e) => setWiltObserved(e.target.checked)}
              className="h-4 w-4 rounded accent-red-500"
            />
            <span>Wilt was observed during that season</span>
          </label>
        </form>
      </div>

      {/* Alert Outcome Feedback Loop */}
      <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Alert Outcome Feedback Loop (Calibration)
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Report whether wilt symptoms appeared or the crop stayed healthy to support ongoing validation.
        </p>

        <div className="mt-3 space-y-3">
          <label htmlFor="feedback-notes" className="sr-only">
            Feedback notes
          </label>
          <input
            id="feedback-notes"
            type="text"
            value={fbNotes}
            onChange={(e) => setFbNotes(e.target.value)}
            placeholder="Optional notes (e.g., crop remained healthy after Trichoderma drenching)..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
          />

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              size="sm"
              onClick={() => handleFeedback(false)}
              disabled={savingFb}
            >
              <ThumbsUp className="h-4 w-4" aria-hidden="true" />
              <span>Disease Did Not Appear</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => handleFeedback(true)}
              disabled={savingFb}
            >
              <ThumbsDown className="h-4 w-4" aria-hidden="true" />
              <span>Wilt Appeared</span>
            </Button>
          </div>

          {fbDoneMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{fbDoneMsg}</span>
            </div>
          )}

          <div className="space-y-1.5 pt-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Recent Farmer Feedback ({summary.feedback.length})
            </div>
            {summary.feedback.slice(0, 3).map((fb) => (
              <div
                key={fb.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50"
              >
                <span className={fb.disease_observed ? 'font-semibold text-red-500' : 'font-semibold text-emerald-500'}>
                  {fb.disease_observed ? 'Wilt Appeared' : 'Healthy Crop'}
                </span>
                {fb.notes && <span className="ml-2 text-slate-600 dark:text-slate-300">· {fb.notes}</span>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
