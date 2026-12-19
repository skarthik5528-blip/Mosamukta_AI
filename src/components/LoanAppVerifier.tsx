import React, { useState } from 'react';
import { BadgeCheck, ExternalLink, ShieldAlert, Search } from 'lucide-react';
import { verifyLoanApp, type LoanAppVerificationResult } from '../engine/loanAppVerifier';
import { t } from '../i18n/translations';
import type { UILanguage } from '../types/analysis';

interface LoanAppVerifierProps {
  uiLang: UILanguage;
}

export const LoanAppVerifier: React.FC<LoanAppVerifierProps> = ({ uiLang }) => {
  const [appName, setAppName] = useState('');
  const [developerName, setDeveloperName] = useState('');
  const [claimedLender, setClaimedLender] = useState('');
  const [storeUrl, setStoreUrl] = useState('');
  const [result, setResult] = useState<LoanAppVerificationResult | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(verifyLoanApp({ appName, developerName, claimedLender, storeUrl }));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900">{t(uiLang, 'app_heading')}</h2>
        <p className="text-sm text-slate-600 mt-1">{t(uiLang, 'app_subheading')}</p>

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'app_name_label')}</label>
            <input
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="e.g. YONO SBI or Karnataka Gramin Mitra Loan (Demo)"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'app_dev_label')}</label>
            <input
              type="text"
              value={developerName}
              onChange={(e) => setDeveloperName(e.target.value)}
              placeholder="e.g. State Bank of India"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'app_lender_label')}</label>
            <input
              type="text"
              value={claimedLender}
              onChange={(e) => setClaimedLender(e.target.value)}
              placeholder="e.g. State Bank of India"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'app_url_label')}</label>
            <input
              type="text"
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
              placeholder="https://play.google.com/store/apps/..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-3 text-xs text-teal-700">
              <a
                href="https://www.rbi.org.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline font-medium"
              >
                RBI Official Portal <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="https://sachet.rbi.org.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline font-medium"
              >
                RBI Sachet Portal <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white font-bold text-sm transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
              {t(uiLang, 'btn_verify_app')}
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            {result.status === 'MATCH FOUND' ? (
              <BadgeCheck className="w-6 h-6 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-6 h-6 text-amber-600" />
            )}
            <span className="text-base font-bold text-slate-900">{result.status}</span>
          </div>

          {result.matchedRecord && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm space-y-1">
              <p><strong>App:</strong> {result.matchedRecord.appName}</p>
              <p><strong>Reference Developer:</strong> {result.matchedRecord.developerName}</p>
              <p><strong>Reference Lender:</strong> {result.matchedRecord.rbiRegisteredLenderName}</p>
              <p className="text-slate-500 text-xs">{result.matchedRecord.notes}</p>
            </div>
          )}

          <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
            {result.findingsKeys.map((k) => (
              <li key={k}>{t(uiLang, k)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
