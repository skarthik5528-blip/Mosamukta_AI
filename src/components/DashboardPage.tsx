import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Link2Off,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { UILanguage } from '../types/analysis';
import type { AnalysisHistoryEntry, DashboardMetrics } from '../services/analysisHistoryStore';

interface DashboardPageProps {
  uiLang: UILanguage;
  metrics: DashboardMetrics;
  recentEntries: AnalysisHistoryEntry[];
  onNavigate: (page: 'message' | 'link' | 'image' | 'history') => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  uiLang: _uiLang,
  metrics,
  recentEntries,
  onNavigate,
}) => {
  const [chartPeriod, setChartPeriod] = useState<'daily' | 'monthly'>('daily');
  const activeSeries = chartPeriod === 'daily' ? metrics.dailyCounts : metrics.monthlyCounts;
  const maxSeriesVal = Math.max(1, ...activeSeries.map((d) => d.count));

  const totalRiskCount =
    metrics.highRiskMessages + metrics.mediumRiskAlerts + metrics.lowRiskResults;

  const primaryCards = [
    {
      label: 'Messages Analyzed',
      value: metrics.messagesAnalyzed,
      Icon: MessageSquareWarning,
      tone: 'bg-[#EEF3EE] text-[#3A5A40]',
    },
    {
      label: 'High-Risk Messages',
      value: metrics.highRiskMessages,
      Icon: ShieldAlert,
      tone: 'bg-rose-50 text-rose-700',
    },
    {
      label: 'Suspicious Links',
      value: metrics.suspiciousLinks,
      Icon: Link2Off,
      tone: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Protected Analysis Sessions',
      value: metrics.protectedSessions,
      Icon: ShieldCheck,
      tone: 'bg-emerald-50 text-emerald-700',
    },
  ];

  const secondaryCards = [
    { label: 'Medium-Risk Alerts', value: metrics.mediumRiskAlerts, Icon: AlertTriangle },
    { label: 'Low-Risk Results', value: metrics.lowRiskResults, Icon: CheckCircle2 },
    { label: 'Text AI Sessions', value: metrics.groqTextSessions, Icon: Sparkles },
    { label: 'Vision AI Sessions', value: metrics.groqVisionSessions, Icon: Cpu },
  ];

  return (
    <div className="space-y-6">
      {/* Primary 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {primaryCards.map(({ label, value, Icon, tone }) => (
          <div
            key={label}
            className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{value}</p>
            </div>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${tone}`}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Secondary 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {secondaryCards.map(({ label, value, Icon }) => (
          <div
            key={label}
            className="bg-white rounded-xl border border-slate-200/80 px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex items-center gap-3"
          >
            <div className="w-9 h-9 rounded-lg bg-[#F4F7F4] text-[#4F6F52] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 truncate">{label}</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">{value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Analytics Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Daily / Monthly Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#4F6F52]" />
                Analysis Overview &amp; Detection Trends
              </h3>
              <p className="text-xs text-slate-500">Based on your actual saved local analysis sessions</p>
            </div>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setChartPeriod('daily')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition ${
                  chartPeriod === 'daily' ? 'bg-white text-[#3A5A40] shadow-xs' : 'text-slate-600'
                }`}
              >
                Daily
              </button>
              <button
                type="button"
                onClick={() => setChartPeriod('monthly')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition ${
                  chartPeriod === 'monthly' ? 'bg-white text-[#3A5A40] shadow-xs' : 'text-slate-600'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          {activeSeries.length === 0 ? (
            <div className="h-44 rounded-xl border border-dashed border-slate-200 bg-[#F8FAF9] flex flex-col items-center justify-center text-center p-4">
              <Activity className="w-7 h-7 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-600">No analysis data recorded yet</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Run a check in Message Checker or Link Checker to see real trends here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('message')}
                className="mt-3 px-3.5 py-1.5 rounded-lg bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold cursor-pointer transition"
              >
                Start Analysis
              </button>
            </div>
          ) : (
            <div className="h-44 flex items-end gap-3 pt-4 pb-1 px-2">
              {activeSeries.map((item) => {
                const heightPct = Math.max(10, Math.round((item.count / maxSeriesVal) * 100));
                return (
                  <div key={item.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[11px] font-semibold text-slate-700 tabular-nums">{item.count}</span>
                    <div
                      className="w-full max-w-[42px] rounded-t-lg bg-[#5E7D60] hover:bg-[#3A5A40] transition-all"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[11px] text-slate-500 font-medium">{item.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Risk & Language Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-3">Risk Level Distribution</h3>
            {totalRiskCount === 0 ? (
              <p className="text-xs text-slate-400 py-3">No risk results recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {[
                  { label: 'High Risk', count: metrics.highRiskMessages, color: 'bg-rose-500' },
                  { label: 'Medium Risk', count: metrics.mediumRiskAlerts, color: 'bg-amber-500' },
                  { label: 'Low Risk', count: metrics.lowRiskResults, color: 'bg-[#4F6F52]' },
                ].map((row) => {
                  const pct = Math.round((row.count / totalRiskCount) * 100);
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700">{row.label}</span>
                        <span className="text-slate-500 tabular-nums">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900 mb-2.5">Language Distribution</h3>
            {metrics.languageDistribution.length === 0 ? (
              <p className="text-xs text-slate-400">No language data yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {metrics.languageDistribution.map((item) => (
                  <span
                    key={item.lang}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F7F4] border border-[#E4EDE5] text-xs font-medium text-slate-700"
                  >
                    <span>{item.lang}</span>
                    <strong className="text-[#3A5A40] tabular-nums">{item.count}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Activity Panel (Never displays full private message content) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900">Recent Analysis Activity</h3>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-semibold text-[#4F6F52] hover:text-[#3A5A40] cursor-pointer"
          >
            View All History →
          </button>
        </div>

        {recentEntries.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No recent activity. Your private message text is never stored in full.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Risk Category</th>
                  <th className="py-2 pr-3 font-semibold">Method</th>
                  <th className="py-2 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentEntries.slice(0, 5).map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{entry.dateKey}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-800 capitalize">
                      {entry.detectionType.replace('_', ' ')}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          entry.riskCategory === 'HIGH'
                            ? 'bg-rose-100 text-rose-800'
                            : entry.riskCategory === 'MEDIUM'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#E4EDE5] text-[#3A5A40]'
                        }`}
                      >
                        {entry.riskCategory}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {entry.detectionMethod === 'groq_vision'
                        ? 'Vision AI'
                        : entry.detectionMethod === 'groq_combined'
                        ? 'Combined AI'
                        : 'Text AI'}
                    </td>
                    <td className="py-2.5 text-slate-600">{entry.shortSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
