import React, { useState } from 'react';
import { AlertTriangle, Link2, Loader2, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { t } from '../i18n/translations';
import { analyzeLinkWithGroqApi } from '../services/groqClient';
import type { GroqLinkAnalysisResponse, UILanguage } from '../types/analysis';

interface LinkCheckerProps {
  uiLang: UILanguage;
  onLinkAnalyzed?: (result: GroqLinkAnalysisResponse) => void;
}

export const LinkChecker: React.FC<LinkCheckerProps> = ({
  uiLang,
  onLinkAnalyzed,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [associatedMessage, setAssociatedMessage] = useState('');
  const [claimedLender, setClaimedLender] = useState('');
  const [result, setResult] = useState<GroqLinkAnalysisResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const runInspect = async () => {
    setErrorMsg(null);
    setResult(null);
    setIsAnalyzing(true);
    try {
      const res = await analyzeLinkWithGroqApi(
        urlInput,
        associatedMessage,
        claimedLender,
        uiLang
      );
      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Groq Link Analysis unavailable.');
        return;
      }
      setResult(res.data);
      onLinkAnalyzed?.(res.data);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleInspect = (e: React.FormEvent) => {
    e.preventDefault();
    void runInspect();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Suspicious Link &amp; Phishing Analyzer
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Analyzes URL structure, lookalike brands, shorteners, and IDN risks. Links are NEVER opened or visited.
          </p>
        </div>

        <form onSubmit={handleInspect} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Suspicious URL *</label>
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={t(uiLang, 'url_placeholder')}
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-4 py-3 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#4F6F52] outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Claimed Lender / Company (Optional)
              </label>
              <input
                type="text"
                value={claimedLender}
                onChange={(e) => setClaimedLender(e.target.value)}
                placeholder="e.g. SBI, RBI, HDFC"
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3.5 py-2.5 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Associated Loan Message (Optional)
              </label>
              <input
                type="text"
                value={associatedMessage}
                onChange={(e) => setAssociatedMessage(e.target.value)}
                placeholder="Optional context from the SMS/WhatsApp message"
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3.5 py-2.5 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-2">
              {[
                'http://loan-verify-rbi.xyz/pay?otp=1',
                'https://bit.ly/3xFakeLoan',
                'http://192.168.1.45:8080/sbi-kyc',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setUrlInput(sample)}
                  className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={isAnalyzing || !urlInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white font-bold text-sm disabled:opacity-50 transition cursor-pointer"
            >
              {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              {isAnalyzing ? 'Inspecting...' : t(uiLang, 'btn_check_url')}
            </button>
          </div>
        </form>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <strong>Link Analysis Error:</strong> {errorMsg}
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
              <span className="text-base font-bold text-slate-900">Risk Level: {result.risk_level}</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1 text-[#3A5A40]">
                <Sparkles className="w-3.5 h-3.5" /> Mosamukta AI
              </span>
              <span>Indicative Score: {result.risk_score} / 100</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#F8FAF9] border border-slate-200 text-xs sm:text-sm space-y-1">
            <div>
              <strong>Parsed Domain:</strong> <code className="font-mono">{result.domain || 'Unknown'}</code>
            </div>
            <div>
              <strong>Explanation:</strong> <span className="text-slate-700">{result.explanation}</span>
            </div>
          </div>

          {result.suspicious_indicators.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-1.5">Suspicious Indicators</h3>
              <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                {result.suspicious_indicators.map((ind, i) => (
                  <li key={i}>{ind}</li>
                ))}
              </ul>
            </div>
          )}

          {result.brand_impersonation.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-1.5">Brand Impersonation Indicators</h3>
              <div className="flex flex-wrap gap-1.5">
                {result.brand_impersonation.map((b, i) => (
                  <span key={i} className="text-xs px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                    {b}
                  </span>
                ))}
              </div>
            </div>
          )}

          {result.recommended_actions.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-1.5">Recommended Safe Actions</h3>
              <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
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
