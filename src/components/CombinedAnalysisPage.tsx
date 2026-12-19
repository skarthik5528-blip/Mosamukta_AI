import React, { useState } from 'react';
import { Image as ImageIcon, Layers, Loader2, ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';
import { analyzeCombinedWithGroqApi } from '../services/groqClient';
import type { GroqCombinedAnalysisResponse, UILanguage } from '../types/analysis';

interface CombinedAnalysisPageProps {
  uiLang: UILanguage;
  onCombinedAnalyzed?: (result: GroqCombinedAnalysisResponse, hasUrl: boolean) => void;
}

export const CombinedAnalysisPage: React.FC<CombinedAnalysisPageProps> = ({
  uiLang,
  onCombinedAnalyzed,
}) => {
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageName, setImageName] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<GroqCombinedAnalysisResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Unsupported image format (use PNG, JPEG, or WEBP).');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Image exceeds 4 MB limit.');
      return;
    }
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const runCombined = async () => {
    setErrorMsg(null);
    setResult(null);
    setIsAnalyzing(true);
    try {
      const res = await analyzeCombinedWithGroqApi(message, url, imageDataUrl, uiLang);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Combined Groq AI analysis unavailable.');
        return;
      }
      setResult(res.data);
      onCombinedAnalyzed?.(res.data, Boolean(url.trim()));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runCombined();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#4F6F52]" />
            Combined Message + Link + Image Analysis
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Analyze a loan message, suspicious URL, and optional screenshot together with separate evidence and relationship reasoning.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Original Message</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Paste the loan SMS or WhatsApp message..."
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] p-3.5 text-sm outline-none focus:bg-white focus:border-[#4F6F52]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Suspicious URL</label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3.5 py-2.5 text-sm font-mono outline-none focus:bg-white focus:border-[#4F6F52]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Optional Screenshot (PNG/JPEG/WEBP • Max 4 MB)
            </label>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-[#F8FAF9] hover:bg-[#EEF3EE] text-xs font-semibold text-slate-700 cursor-pointer">
              <ImageIcon className="w-4 h-4 text-[#4F6F52]" />
              <span>{imageName || 'Attach Optional Screenshot'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageChange}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isAnalyzing || (!message.trim() && !url.trim() && !imageDataUrl)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white font-bold text-sm disabled:opacity-50 transition cursor-pointer"
            >
              {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
              {isAnalyzing ? 'Running Combined Analysis...' : 'RUN COMBINED ANALYSIS'}
            </button>
          </div>
        </form>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <strong>Combined Analysis Error:</strong> {errorMsg}
        </div>
      )}

      {result && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {result.risk_level === 'HIGH' ? (
                <ShieldAlert className="w-6 h-6 text-rose-600" />
              ) : result.risk_level === 'MEDIUM' ? (
                <AlertTriangle className="w-6 h-6 text-amber-600" />
              ) : (
                <ShieldCheck className="w-6 h-6 text-[#4F6F52]" />
              )}
              <span className="text-base font-bold text-slate-900">Combined Risk: {result.risk_level}</span>
            </div>
            <span className="text-xs font-semibold text-slate-600">
              Mosamukta AI • Score: {result.risk_score}/100
            </span>
          </div>

          <p className="text-sm text-slate-700">{result.summary}</p>
          {result.relationship_explanation && (
            <div className="p-3.5 rounded-xl bg-[#F4F7F4] border border-[#C8DAC9] text-sm text-slate-800">
              <strong>How Message &amp; Link Relate:</strong> {result.relationship_explanation}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200">
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Message Evidence</h3>
              {result.message_evidence.length === 0 ? (
                <p className="text-xs text-slate-400">No message evidence.</p>
              ) : (
                <ul className="text-xs sm:text-sm text-slate-700 list-disc pl-4 space-y-1">
                  {result.message_evidence.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200">
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Link Evidence</h3>
              {result.link_evidence.length === 0 ? (
                <p className="text-xs text-slate-400">No link evidence.</p>
              ) : (
                <ul className="text-xs sm:text-sm text-slate-700 list-disc pl-4 space-y-1">
                  {result.link_evidence.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200">
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Image Evidence</h3>
              {result.image_evidence.length === 0 ? (
                <p className="text-xs text-slate-400">No image evidence.</p>
              ) : (
                <ul className="text-xs sm:text-sm text-slate-700 list-disc pl-4 space-y-1">
                  {result.image_evidence.map((im, i) => (
                    <li key={i}>{im}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {result.recommended_actions.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-1.5">Recommended Safe Actions</h3>
              <ul className="text-sm text-slate-700 list-disc pl-5 space-y-1">
                {result.recommended_actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
            <strong>Limitations:</strong> {result.limitations.join(' • ')}
          </p>
        </div>
      )}
    </div>
  );
};
