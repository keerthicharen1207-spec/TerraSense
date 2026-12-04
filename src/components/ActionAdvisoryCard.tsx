import React, { useState } from 'react';
import { BellRing, CheckCircle2, Droplets, RefreshCw, Sprout, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { ActionRecord, AlertRecord, RiskScore } from '@/src/lib/types';

interface ActionAdvisoryCardProps {
  farmName: string;
  risk: RiskScore;
  alerts: AlertRecord[];
  onAcknowledgeAlert: (alertId: string, actionType?: ActionRecord['type']) => Promise<void>;
}

export const ActionAdvisoryCard: React.FC<ActionAdvisoryCardProps> = ({
  farmName,
  risk,
  alerts,
  onAcknowledgeAlert,
}) => {
  const [speaking, setSpeaking] = useState(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);

  const activeAlert = alerts.find((a) => !a.acknowledged) ?? alerts[0];

  const speakAdvisory = () => {
    const script =
      `TerraSense advisory for ${farmName}. Current wilt risk is ${risk.score} out of 100, ${risk.levelHi} level. ` +
      `${risk.actionsHi.urgencyHi} ` +
      `Trichoderma action: ${risk.actionsHi.trichodermaHi} ` +
      `Irrigation guidance: ${risk.actionsHi.irrigationHi}`;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (speaking) {
        window.speechSynthesis.cancel();
        setSpeaking(false);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(script);
        utterance.lang = 'en-IN';
        utterance.rate = 0.96;
        const voices = window.speechSynthesis.getVoices();
        const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (enVoice) {
          utterance.voice = enVoice;
        }
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => {
          setSpeaking(false);
          setTtsNotice('Browser speech voice unavailable — read the full action plan below.');
        };
        setSpeaking(true);
        setTtsNotice('Playing voice advisory...');
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        setSpeaking(false);
      }
    }
    setTtsNotice('Text-to-speech is not supported in this browser — review the written plan below.');
  };

  const handleAck = async (alertId: string, actionType: ActionRecord['type']) => {
    setBusyAlertId(alertId);
    try {
      await onAcknowledgeAlert(alertId, actionType);
    } finally {
      setBusyAlertId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Do This Today (Action Engine)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {risk.actionsHi.urgencyHi}
          </p>
        </div>

        <Button
          type="button"
          onClick={speakAdvisory}
          variant={speaking ? 'destructive' : 'default'}
          size="sm"
          aria-label="Listen to voice advisory"
        >
          {speaking ? (
            <>
              <VolumeX className="h-4 w-4" aria-hidden="true" />
              <span>Stop Audio</span>
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Listen to Advisory (TTS)</span>
            </>
          )}
        </Button>
      </div>

      {ttsNotice && (
        <div
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
          role="status"
        >
          {ttsNotice}
        </div>
      )}

      {activeAlert && (risk.level === 'Warning' || risk.level === 'Critical' || !activeAlert.acknowledged) && (
        <div
          className={`rounded-xl border p-3.5 ${
            activeAlert.acknowledged
              ? 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950/60'
              : 'border-orange-500/40 bg-orange-500/10'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {activeAlert.acknowledged
                    ? 'Preventive Field Alert — This alert has been acknowledged and treatment was logged.'
                    : 'Preventive Field Alert — Immediate root-zone action is recommended before symptoms appear.'}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {activeAlert.message}
                </p>
              </div>
            </div>

            {!activeAlert.acknowledged ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busyAlertId === activeAlert.id}
                  onClick={() => handleAck(activeAlert.id, 'trichoderma')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Acknowledge Alert + Log Trichoderma</span>
                </Button>
              </div>
            ) : (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Action Logged
              </span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Sprout className="h-4 w-4" aria-hidden="true" />
            <span>1. Trichoderma & Seed Treatment</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {risk.actionsHi.trichodermaHi}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-400">
            <Droplets className="h-4 w-4" aria-hidden="true" />
            <span>2. Irrigation Adjustment</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {risk.actionsHi.irrigationHi}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>3. Crop Rotation Advice</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
            {risk.actionsHi.rotationHi}
          </p>
        </div>
      </div>
    </div>
  );
};
