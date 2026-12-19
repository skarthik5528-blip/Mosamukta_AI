import React, { useMemo, useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import type { RiskCategory } from '../types/analysis';
import type { AnalysisHistoryEntry } from '../services/analysisHistoryStore';

interface AnalysisHistoryPageProps {
  entries: AnalysisHistoryEntry[];
  onClearHistory: () => void;
}

export const AnalysisHistoryPage: React.FC<AnalysisHistoryPageProps> = ({
  entries,
  onClearHistory,
}) => {
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskCategory>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (riskFilter !== 'ALL' && e.riskCategory !== riskFilter) return false;
      if (dateFilter && e.dateKey !== dateFilter) return false;
      return true;
    });
  }, [entries, riskFilter, dateFilter]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-[#4F6F52]" />
            Analysis History
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Only anonymized risk summaries are stored locally. Full private message text is never saved.
          </p>
        </div>

        <button
          type="button"
          onClick={onClearHistory}
          disabled={entries.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 disabled:opacity-40 transition cursor-pointer self-start"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear History
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#F8FAF9] border border-slate-200">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Risk Category</label>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'ALL' | RiskCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#4F6F52]"
          >
            <option value="ALL">All Categories</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
            <option value="UNKNOWN">UNKNOWN</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date</label>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-[#4F6F52]"
          />
        </div>

        {(riskFilter !== 'ALL' || dateFilter) && (
          <button
            type="button"
            onClick={() => {
              setRiskFilter('ALL');
              setDateFilter('');
            }}
            className="mt-4 text-xs font-semibold text-[#4F6F52] hover:underline cursor-pointer"
          >
            Reset Filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
          No analysis history matches the selected filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-semibold">Date</th>
                <th className="py-2.5 pr-3 font-semibold">Type</th>
                <th className="py-2.5 pr-3 font-semibold">Risk</th>
                <th className="py-2.5 pr-3 font-semibold">Method</th>
                <th className="py-2.5 pr-3 font-semibold">Language</th>
                <th className="py-2.5 font-semibold">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{item.dateKey}</td>
                  <td className="py-2.5 pr-3 capitalize text-slate-800">{item.detectionType.replace('_', ' ')}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        item.riskCategory === 'HIGH'
                          ? 'bg-rose-100 text-rose-800'
                          : item.riskCategory === 'MEDIUM'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#E4EDE5] text-[#3A5A40]'
                      }`}
                    >
                      {item.riskCategory}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {item.detectionMethod === 'groq_vision'
                      ? 'Vision AI'
                      : item.detectionMethod === 'groq_combined'
                      ? 'Combined AI'
                      : 'Text AI'}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{item.detectedLanguage}</td>
                  <td className="py-2.5 text-slate-600">{item.shortSummary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
