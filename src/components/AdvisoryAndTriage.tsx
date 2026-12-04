import React, { useState } from 'react';
import { Camera, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import type { FarmSummary } from '@/src/lib/types';

interface AdvisoryAndTriageProps {
  summary: FarmSummary;
}

interface ChatMessage {
  role: 'farmer' | 'assistant';
  text: string;
  provider?: string;
}

export const AdvisoryAndTriage: React.FC<AdvisoryAndTriageProps> = ({ summary }) => {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `Hello! I am the TerraSense Advisory Assistant. Ask any question about irrigation, Trichoderma timing, or crop rotation for ${summary.farm.name}.`,
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [notes, setNotes] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageResult, setTriageResult] = useState<{
    statusHi: string;
    confidenceLabelHi: string;
    recommendationHi: string;
    disclaimerHi: string;
    provider: string;
  } | null>(null);

  const askQuestion = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (!q) return;
    setMessages((prev) => [...prev, { role: 'farmer', text: q }]);
    if (!promptText) setQuestion('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/advisory/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ farm_id: summary.farm.id, question: q }),
      });
      if (res.ok) {
        const data = (await res.json()) as { replyHi: string; provider: string };
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: data.replyHi, provider: data.provider },
        ]);
      }
    } finally {
      setChatLoading(false);
    }
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const submitTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    setTriageLoading(true);
    try {
      const res = await fetch('/api/vision/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farm_id: summary.farm.id,
          imageBase64: photoPreview ?? undefined,
          mimeType: photoMime,
          notes,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setTriageResult(data);
      }
    } finally {
      setTriageLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* WhatsApp-style Advisory Chat */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              WhatsApp Advisory Chat Agent
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Instant guidance tailored to your plot&apos;s latest soil moisture, temperature, and wilt risk.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {[
              'Should I apply light irrigation today?',
              'How and when should I apply Trichoderma?',
              'Which crop should I rotate next season?',
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => askQuestion(chip)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="mt-3 max-h-[280px] space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                  m.role === 'farmer'
                    ? 'ml-8 bg-emerald-600 text-white'
                    : 'mr-8 border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                <p>{m.text}</p>
                {m.provider && (
                  <p className="mt-1 text-[10px] opacity-70">
                    Source: {m.provider === 'gemini-4-hydrogen' ? 'Gemini AI' : 'Local Agronomy Rule Fallback'}
                  </p>
                )}
              </div>
            ))}
            {chatLoading && (
              <p className="text-xs text-slate-500">Generating advisory reply...</p>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askQuestion();
          }}
          className="mt-3 flex gap-2"
        >
          <label htmlFor="chat-question-input" className="sr-only">
            Type your question
          </label>
          <input
            id="chat-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about your field..."
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <Button type="submit" disabled={chatLoading || !question.trim()}>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Ask</span>
          </Button>
        </form>
      </div>

      {/* Secondary Leaf/Seedling Photo Triage */}
      <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Leaf / Seedling Photo Triage (Secondary Check Only)
          </h2>
        </div>

        <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Notice: Photo triage is a secondary check only — it does not replace pre-symptom soil-risk early warnings.
          </span>
        </div>

        <form onSubmit={submitTriage} className="mt-3 space-y-3">
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Select a cumin leaf or root-zone photo (optional)
            </span>
            <div className="mt-1.5 flex items-center gap-3">
              <label
                htmlFor="triage-photo-input"
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{photoPreview ? 'Change Photo' : 'Choose Photo'}</span>
              </label>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {photoPreview ? 'Photo selected' : 'No file selected'}
              </span>
              <input
                id="triage-photo-input"
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="sr-only"
              />
            </div>
          </div>

          {photoPreview && (
            <img
              src={photoPreview}
              alt="Uploaded cumin plant sample"
              referrerPolicy="no-referrer"
              className="h-36 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-800"
            />
          )}

          <div>
            <label htmlFor="triage-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Describe visible symptoms (e.g., lower leaves yellowing or drooping)
            </label>
            <textarea
              id="triage-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Example: Lower leaves showing mild yellowing and midday wilting..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <Button type="submit" variant="secondary" disabled={triageLoading}>
            {triageLoading ? 'Running triage...' : 'Run Secondary Photo Check'}
          </Button>
        </form>

        {triageResult && (
          <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <div className="font-semibold text-slate-900 dark:text-white">
              {triageResult.statusHi}
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              {triageResult.confidenceLabelHi}
            </div>
            <p className="leading-relaxed text-slate-700 dark:text-slate-200">
              {triageResult.recommendationHi}
            </p>
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              {triageResult.disclaimerHi}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
