import React, { useState } from 'react';
import { Calculator, AlertTriangle } from 'lucide-react';
import { calculateLoanCost, type LoanCostInput } from '../engine/loanCalculator';
import { t } from '../i18n/translations';
import type { UILanguage } from '../types/analysis';

interface LoanCostAnalyzerProps {
  uiLang: UILanguage;
}

const DEFAULT_OFFER_A: LoanCostInput = {
  advertisedAmount: 50000,
  actualReceived: 45000,
  processingFee: 1500,
  additionalCharges: 500,
  repaymentAmount: 56000,
  durationDays: 90,
  installments: 3,
};

const DEFAULT_OFFER_B: LoanCostInput = {
  advertisedAmount: 50000,
  actualReceived: 49000,
  processingFee: 500,
  additionalCharges: 0,
  repaymentAmount: 53000,
  durationDays: 90,
  installments: 3,
};

export const LoanCostAnalyzer: React.FC<LoanCostAnalyzerProps> = ({ uiLang }) => {
  const [offerA, setOfferA] = useState<LoanCostInput>(DEFAULT_OFFER_A);
  const [offerB, setOfferB] = useState<LoanCostInput>(DEFAULT_OFFER_B);
  const [compareEnabled, setCompareEnabled] = useState(false);

  const resA = calculateLoanCost(offerA);
  const resB = compareEnabled ? calculateLoanCost(offerB) : null;

  const renderForm = (
    title: string,
    data: LoanCostInput,
    onChange: (next: LoanCostInput) => void
  ) => {
    const res = calculateLoanCost(data);
    const fields: Array<{ key: keyof LoanCostInput; labelKey: string }> = [
      { key: 'advertisedAmount', labelKey: 'calc_advertised' },
      { key: 'actualReceived', labelKey: 'calc_received' },
      { key: 'processingFee', labelKey: 'calc_proc_fee' },
      { key: 'additionalCharges', labelKey: 'calc_extra' },
      { key: 'repaymentAmount', labelKey: 'calc_repay' },
      { key: 'durationDays', labelKey: 'calc_days' },
      { key: 'installments', labelKey: 'calc_installments' },
    ];

    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-teal-700" />
          {title}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{t(uiLang, f.labelKey)}</label>
              <input
                type="number"
                min={0}
                value={data[f.key]}
                onChange={(e) => onChange({ ...data, [f.key]: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
              />
            </div>
          ))}
        </div>

        {!res.isValid ? (
          <p className="text-sm text-rose-600">{t(uiLang, res.errorKey || 'calc_invalid_inputs')}</p>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">{t(uiLang, 'calc_net_received')}</span>
              <strong>₹{res.netReceived.toLocaleString('en-IN')}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t(uiLang, 'calc_upfront')}</span>
              <strong>₹{res.upfrontDeductions.toLocaleString('en-IN')}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t(uiLang, 'calc_total_cost')}</span>
              <strong className="text-rose-700">₹{res.totalBorrowingCost.toLocaleString('en-IN')}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t(uiLang, 'calc_cost_pct')}</span>
              <strong>{res.costPercentage}%</strong>
            </div>
            {res.annualizedRatePercent !== null && (
              <div className="flex justify-between">
                <span className="text-slate-600">{t(uiLang, 'calc_annualized')}</span>
                <strong>{res.annualizedRatePercent}%</strong>
              </div>
            )}
            {res.aprPercent !== null && (
              <div className="flex justify-between">
                <span className="text-slate-600">{t(uiLang, 'calc_apr')}</span>
                <strong>{res.aprPercent}%</strong>
              </div>
            )}
            {res.isShortPeriodWarning && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                {t(uiLang, 'calc_short_period_note')}
              </p>
            )}
            {res.isPredatoryCostWarning && (
              <p className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {t(uiLang, 'calc_predatory_warn')}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">{t(uiLang, 'calc_heading')}</h2>
          <p className="text-sm text-slate-600 mt-0.5">{t(uiLang, 'calc_subheading')}</p>
        </div>
        <button
          type="button"
          onClick={() => setCompareEnabled((v) => !v)}
          className="px-4 py-2 rounded-xl border border-teal-200 bg-teal-50 text-teal-800 text-xs sm:text-sm font-semibold hover:bg-teal-100 transition cursor-pointer"
        >
          {compareEnabled ? 'Hide Offer B' : t(uiLang, 'calc_offer_b')}
        </button>
      </div>

      <div className={`grid grid-cols-1 ${compareEnabled ? 'lg:grid-cols-2' : ''} gap-5`}>
        {renderForm(t(uiLang, 'calc_offer_a'), offerA, setOfferA)}
        {compareEnabled && renderForm(t(uiLang, 'calc_offer_b'), offerB, setOfferB)}
      </div>

      {compareEnabled && resA.isValid && resB?.isValid && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 text-sm text-teal-900">
          <strong>Comparison Summary:</strong>{' '}
          {resA.totalBorrowingCost < resB.totalBorrowingCost
            ? `Offer A costs ₹${(resB.totalBorrowingCost - resA.totalBorrowingCost).toLocaleString('en-IN')} less than Offer B.`
            : resB.totalBorrowingCost < resA.totalBorrowingCost
            ? `Offer B costs ₹${(resA.totalBorrowingCost - resB.totalBorrowingCost).toLocaleString('en-IN')} less than Offer A.`
            : 'Both offers have the same total borrowing cost.'}
        </div>
      )}
    </div>
  );
};
