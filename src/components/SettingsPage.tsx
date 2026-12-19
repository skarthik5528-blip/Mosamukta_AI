import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Wifi,
  XCircle,
} from 'lucide-react';
import {
  checkBackendHealth,
  getApiBaseUrl,
  getPublicWebsiteUrl,
  isValidHttpUrl,
  testGroqBackendConnection,
  type BackendHealthStatus,
  type ConnectionTestResult,
  type ModelVerificationStatus,
} from '../services/groqClient';
import type { UILanguage } from '../types/analysis';

interface SettingsPageProps {
  uiLang: UILanguage;
  onChangeUiLang: (lang: UILanguage) => void;
  saveHistoryEnabled: boolean;
  onToggleSaveHistory: (enabled: boolean) => void;
  onClearHistory: () => void;
}

function formatModelStatusLabel(
  status: ModelVerificationStatus | undefined,
  isTesting: boolean
): { text: string; tone: 'ok' | 'warn' | 'err' | 'muted' } {
  if (isTesting || status === 'TESTING') return { text: 'Testing...', tone: 'muted' };
  if (status === 'AVAILABLE') return { text: 'Available', tone: 'ok' };
  if (status === 'UNAVAILABLE') return { text: 'Unavailable', tone: 'err' };
  if (
    status === 'INFERENCE_FAILED' ||
    status === 'AUTHENTICATION_ERROR' ||
    status === 'RATE_LIMITED' ||
    status === 'TEST_CONFIGURATION_ERROR' ||
    status === 'CONNECTION_ERROR'
  ) {
    return { text: `Verification Failed (${status})`, tone: 'err' };
  }
  return { text: 'Not Tested', tone: 'muted' };
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  uiLang,
  onChangeUiLang,
  saveHistoryEnabled,
  onToggleSaveHistory,
  onClearHistory,
}) => {
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [copyStatus, setCopyStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const verifyingRef = useRef(false);

  const publicWebsiteUrl = getPublicWebsiteUrl();
  const backendApiUrl =
    getApiBaseUrl() ||
    (typeof window !== 'undefined' ? `${window.location.origin}/api` : 'http://localhost:8787');

  const runFullVerification = async () => {
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setIsVerifying(true);
    try {
      const [h, t] = await Promise.all([checkBackendHealth(), testGroqBackendConnection()]);
      setHealth(h);
      setTestResult(t);
    } finally {
      verifyingRef.current = false;
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const h = await checkBackendHealth();
      if (active) setHealth(h);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCopyWebsiteLink = async () => {
    setCopyStatus(null);
    if (!publicWebsiteUrl || !isValidHttpUrl(publicWebsiteUrl)) {
      setCopyStatus({
        ok: false,
        message:
          'Public Website URL is missing or invalid. Configure VITE_PUBLIC_APP_URL (http:// or https://).',
      });
      return;
    }

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(publicWebsiteUrl);
      setCopyStatus({
        ok: true,
        message: `Copied public URL: ${publicWebsiteUrl}`,
      });
    } catch {
      setCopyStatus({
        ok: false,
        message: 'Unable to copy to clipboard automatically. Please copy the URL manually.',
      });
    }
  };

  const backendConnected =
    testResult ? testResult.backend_status === 'CONNECTED' : Boolean(health?.reachable);
  const apiKeyStatus = testResult
    ? testResult.api_key_status
    : health?.groqConfigured
    ? 'CONFIGURED'
    : 'MISSING';

  const textBadge = formatModelStatusLabel(testResult?.text_model_status, isVerifying);
  const visionBadge = formatModelStatusLabel(testResult?.vision_model_status, isVerifying);

  return (
    <div className="space-y-5">
      {/* Language Preferences */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-3">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#4F6F52]" />
          Language Preferences
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {[
            { code: 'en' as UILanguage, label: 'English' },
            { code: 'kn' as UILanguage, label: 'ಕನ್ನಡ (Kannada)' },
            { code: 'hi' as UILanguage, label: 'हिन्दी (Hindi)' },
            { code: 'te' as UILanguage, label: 'తెలుగు (Telugu)' },
            { code: 'ta' as UILanguage, label: 'தமிழ் (Tamil)' },
          ].map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => onChangeUiLang(opt.code)}
              className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                uiLang === opt.code
                  ? 'bg-[#EEF3EE] border-[#4F6F52] text-[#2C4430]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Website Sharing & API Configuration */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[#4F6F52]" />
              Website Sharing &amp; API Configuration
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Share your configured HTTP/HTTPS website link. A public HTTPS link is available once deployed to hosting.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyWebsiteLink()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold transition cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Website Link
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200">
            <span className="text-slate-500 block mb-1">Public Website URL</span>
            <code className="font-mono font-semibold text-slate-800 break-all select-all">
              {publicWebsiteUrl || 'Not configured (set VITE_PUBLIC_APP_URL)'}
            </code>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200">
            <span className="text-slate-500 block mb-1">Backend API URL</span>
            <code className="font-mono font-semibold text-slate-800 break-all select-all">
              {backendApiUrl}
            </code>
          </div>
        </div>

        {copyStatus && (
          <div
            role="status"
            className={`p-3 rounded-xl border text-xs font-medium ${
              copyStatus.ok
                ? 'bg-[#EEF3EE] border-[#C8DAC9] text-[#2C4430]'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {copyStatus.message}
          </div>
        )}
      </div>

      {/* AI Engine Status & Independent Model Verification */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#4F6F52]" />
              AI Engine Status &amp; Models
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              API key is stored strictly on the backend server (.env) and is never exposed to the browser.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void runFullVerification()}
              disabled={isVerifying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
              Refresh Status
            </button>
            <button
              type="button"
              onClick={() => void runFullVerification()}
              disabled={isVerifying}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isVerifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wifi className="w-3.5 h-3.5" />}
              {isVerifying ? 'Testing...' : 'Test AI Connection'}
            </button>
          </div>
        </div>

        {/* 4 Independent Status Cards: Backend, API Key, Text Model, Vision Model */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200 space-y-1">
            <span className="text-slate-500 block">Backend</span>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              {backendConnected ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{backendConnected ? 'Connected' : 'Disconnected'}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200 space-y-1">
            <span className="text-slate-500 block">API Key</span>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              {apiKeyStatus === 'CONFIGURED' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>
                {apiKeyStatus === 'CONFIGURED'
                  ? 'Configured'
                  : apiKeyStatus === 'INVALID'
                  ? 'Invalid'
                  : 'Missing'}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200 space-y-1">
            <span className="text-slate-500 block">
              Text Model:{' '}
              <code className="font-mono text-slate-700">
                {testResult?.text_model || health?.textModel || 'openai/gpt-oss-120b'}
              </code>
            </span>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              {textBadge.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : textBadge.tone === 'err' ? (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <Loader2 className={`w-4 h-4 text-slate-400 shrink-0 ${isVerifying ? 'animate-spin' : ''}`} />
              )}
              <span>{textBadge.text}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-slate-200 space-y-1">
            <span className="text-slate-500 block">
              Vision Model:{' '}
              <code className="font-mono text-slate-700">
                {testResult?.vision_model || health?.visionModel || 'qwen/qwen3.8-27b'}
              </code>
            </span>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              {visionBadge.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : visionBadge.tone === 'err' ? (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <Loader2 className={`w-4 h-4 text-slate-400 shrink-0 ${isVerifying ? 'animate-spin' : ''}`} />
              )}
              <span>{visionBadge.text}</span>
            </div>
          </div>
        </div>

        {testResult && (
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
              testResult.success
                ? 'bg-[#EEF3EE] border-[#C8DAC9] text-[#2C4430]'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
              <span>{testResult.message}</span>
              <span className="font-normal">
                Last Tested: {new Date(testResult.testedAt).toLocaleString()}
              </span>
            </div>
            {testResult.text_error && (
              <p>
                <strong>Text Model Diagnostic:</strong> {testResult.text_error}
              </p>
            )}
            {testResult.vision_error && (
              <p>
                <strong>Vision Model Diagnostic:</strong> {testResult.vision_error}
              </p>
            )}
            {testResult.rateLimitInfo && (
              <p>
                Rate Limits — Remaining Requests: {testResult.rateLimitInfo.remainingRequests || 'N/A'},
                Remaining Tokens: {testResult.rateLimitInfo.remainingTokens || 'N/A'}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Local Analysis History Storage */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-4">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Database className="w-4 h-4 text-[#4F6F52]" />
          Local Analysis History
        </h3>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={saveHistoryEnabled}
            onChange={(e) => onToggleSaveHistory(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#4F6F52]"
          />
          <div>
            <span className="text-sm font-semibold text-slate-800">
              Save anonymized analysis summaries locally in browser
            </span>
            <p className="text-xs text-slate-500">
              Powers Dashboard charts &amp; Analysis History without storing full private messages or images.
            </p>
          </div>
        </label>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClearHistory}
            className="px-3.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            Clear Saved History
          </button>
        </div>
      </div>
    </div>
  );
};
