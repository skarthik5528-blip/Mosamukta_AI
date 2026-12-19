import React, { Suspense, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bot,
  Calculator,
  History,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Link2,
  Menu,
  MessageSquareWarning,
  Newspaper,
  Play,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { DashboardPage } from './components/DashboardPage';
import {
  clearAnalysisHistory,
  computeDashboardMetrics,
  loadAnalysisHistory,
  saveAnalysisHistory,
  type AnalysisHistoryEntry,
} from './services/analysisHistoryStore';
import type {
  GroqCombinedAnalysisResponse,
  GroqImageAnalysisResponse,
  GroqLinkAnalysisResponse,
  GroqMessageAnalysisResponse,
  UILanguage,
} from './types/analysis';

const MessageChecker = React.lazy(() =>
  import('./components/MessageChecker').then((m) => ({ default: m.MessageChecker }))
);
const LinkChecker = React.lazy(() =>
  import('./components/LinkChecker').then((m) => ({ default: m.LinkChecker }))
);
const ScreenshotOcr = React.lazy(() =>
  import('./components/ScreenshotOcr').then((m) => ({ default: m.ScreenshotOcr }))
);
const CombinedAnalysisPage = React.lazy(() =>
  import('./components/CombinedAnalysisPage').then((m) => ({ default: m.CombinedAnalysisPage }))
);
const LoanAppVerifier = React.lazy(() =>
  import('./components/LoanAppVerifier').then((m) => ({ default: m.LoanAppVerifier }))
);
const LoanCostAnalyzer = React.lazy(() =>
  import('./components/LoanCostAnalyzer').then((m) => ({ default: m.LoanCostAnalyzer }))
);
const FraudRescueMode = React.lazy(() =>
  import('./components/FraudRescueMode').then((m) => ({ default: m.FraudRescueMode }))
);
const AnalysisHistoryPage = React.lazy(() =>
  import('./components/AnalysisHistoryPage').then((m) => ({ default: m.AnalysisHistoryPage }))
);
const SettingsPage = React.lazy(() =>
  import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AiAssistantPage = React.lazy(() =>
  import('./components/AiAssistantPage').then((m) => ({ default: m.AiAssistantPage }))
);
const FeedPage = React.lazy(() =>
  import('./components/FeedPage').then((m) => ({ default: m.FeedPage }))
);

export type PageRoute =
  | 'dashboard'
  | 'message'
  | 'link'
  | 'image'
  | 'combined'
  | 'feed'
  | 'assistant'
  | 'app_verify'
  | 'calculator'
  | 'rescue'
  | 'history'
  | 'settings';

const VALID_ROUTES: PageRoute[] = [
  'dashboard',
  'message',
  'link',
  'image',
  'combined',
  'feed',
  'assistant',
  'app_verify',
  'calculator',
  'rescue',
  'history',
  'settings',
];

function getInitialRoute(): PageRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const rawHash = window.location.hash.replace(/^#\/?/, '').split('?')[0] as PageRoute;
  return VALID_ROUTES.includes(rawHash) ? rawHash : 'dashboard';
}

const PAGE_TITLES: Record<PageRoute, string> = {
  dashboard: 'Dashboard Overview',
  message: 'Message Checker',
  link: 'Link Checker',
  image: 'Image Scanner',
  combined: 'Combined Analysis',
  feed: 'Community Fraud Feed',
  assistant: 'Mosamukta AI Assistant',
  app_verify: 'Loan Verification',
  calculator: 'Loan Cost Analyzer',
  rescue: 'Fraud Rescue',
  history: 'Analysis History',
  settings: 'Settings',
};

export function App() {
  const [uiLang, setUiLang] = useState<UILanguage>('en');
  const [activeRoute, setActiveRoute] = useState<PageRoute>(getInitialRoute);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [saveHistoryEnabled, setSaveHistoryEnabled] = useState(true);
  const [historyEntries, setHistoryEntries] = useState<AnalysisHistoryEntry[]>(() =>
    loadAnalysisHistory()
  );

  useEffect(() => {
    const onHashChange = () => setActiveRoute(getInitialRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = (route: PageRoute) => {
    setActiveRoute(route);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.location.hash = `/${route}`;
    }
  };

  const metrics = useMemo(() => computeDashboardMetrics(historyEntries), [historyEntries]);

  const appendHistoryEntry = (entry: AnalysisHistoryEntry) => {
    if (!saveHistoryEnabled) return;
    const next = [entry, ...historyEntries].slice(0, 200);
    setHistoryEntries(next);
    saveAnalysisHistory(next);
  };

  const handleMessageAnalyzed = (res: GroqMessageAnalysisResponse) => {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    appendHistoryEntry({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestampIso: now.toISOString(),
      dateKey,
      monthKey: dateKey.slice(0, 7),
      detectionType: 'message',
      riskCategory: res.risk_level,
      detectedLanguage: res.language || 'Unknown',
      indicatorScore: res.risk_score,
      suspiciousUrlCount: 0,
      detectionMethod: 'groq_text',
      shortSummary: `${res.detected_threats.length} threat(s), Groq score ${res.risk_score}/100`,
    });
  };

  const handleLinkAnalyzed = (res: GroqLinkAnalysisResponse) => {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    appendHistoryEntry({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestampIso: now.toISOString(),
      dateKey,
      monthKey: dateKey.slice(0, 7),
      detectionType: 'link',
      riskCategory: res.risk_level,
      detectedLanguage: 'URL',
      indicatorScore: res.risk_score,
      suspiciousUrlCount: res.risk_level === 'HIGH' || res.risk_level === 'MEDIUM' ? 1 : 0,
      detectionMethod: 'groq_text',
      shortSummary: `URL (${res.domain || 'unparsed'}), ${res.suspicious_indicators.length} indicator(s)`,
    });
  };

  const handleImageAnalyzed = (res: GroqImageAnalysisResponse) => {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    appendHistoryEntry({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestampIso: now.toISOString(),
      dateKey,
      monthKey: dateKey.slice(0, 7),
      detectionType: 'image',
      riskCategory: res.risk_level,
      detectedLanguage: res.language || 'Image',
      indicatorScore: res.risk_score,
      suspiciousUrlCount: 0,
      detectionMethod: 'groq_vision',
      shortSummary: `Vision scan: ${res.detected_threats.length} threat(s), score ${res.risk_score}/100`,
    });
  };

  const handleCombinedAnalyzed = (res: GroqCombinedAnalysisResponse, hasUrl: boolean) => {
    const now = new Date();
    const dateKey = now.toISOString().slice(0, 10);
    appendHistoryEntry({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestampIso: now.toISOString(),
      dateKey,
      monthKey: dateKey.slice(0, 7),
      detectionType: 'combined',
      riskCategory: res.risk_level,
      detectedLanguage: res.language || 'Unknown',
      indicatorScore: res.risk_score,
      suspiciousUrlCount: hasUrl && (res.risk_level === 'HIGH' || res.risk_level === 'MEDIUM') ? 1 : 0,
      detectionMethod: 'groq_combined',
      shortSummary: `Combined scan, score ${res.risk_score}/100`,
    });
  };

  const handleClearHistory = () => {
    setHistoryEntries([]);
    clearAnalysisHistory();
  };

  const navItems: Array<{ id: PageRoute; label: string; Icon: typeof Shield }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'message', label: 'Message Checker', Icon: MessageSquareWarning },
    { id: 'link', label: 'Link Checker', Icon: Link2 },
    { id: 'image', label: 'Image Scanner', Icon: ImageIcon },
    { id: 'combined', label: 'Combined Analysis', Icon: Layers },
    { id: 'assistant', label: 'AI Assistant', Icon: Bot },
    { id: 'app_verify', label: 'Loan Verification', Icon: BadgeCheck },
    { id: 'calculator', label: 'Loan Cost Analyzer', Icon: Calculator },
    { id: 'rescue', label: 'Fraud Rescue', Icon: ShieldAlert },
    { id: 'history', label: 'Analysis History', Icon: History },
    { id: 'feed', label: 'Feed', Icon: Newspaper },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const langOptions: Array<{ code: UILanguage; label: string }> = [
    { code: 'en', label: 'English' },
    { code: 'kn', label: 'ಕನ್ನಡ' },
    { code: 'hi', label: 'हिन्दी' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'ta', label: 'தமிழ்' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 flex">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Fixed Left Sidebar (10 Independent Routes) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#4F6F52] text-white flex items-center justify-center shadow-xs">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900 block">Mosamukta AI</span>
              <span className="text-[11px] text-slate-500 block">Financial Fraud Protection</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Sidebar Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(({ id, label, Icon }) => {
            const isActive = activeRoute === id;
            const isRescue = id === 'rescue';
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigateTo(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  isActive
                    ? 'bg-[#EEF3EE] text-[#2C4430] font-semibold border-l-4 border-[#4F6F52]'
                    : isRescue
                    ? 'text-rose-700 hover:bg-rose-50'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="p-3 rounded-xl bg-[#F4F7F4] border border-[#E4EDE5] text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[#2C4430]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Mosamukta AI Engine</span>
            </div>
            <p className="text-[11px] text-slate-600">Cloud Text &amp; Vision Analysis</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-6 py-3.5">
          <div className="max-w-6xl mx-auto flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div>
                  <p className="text-xs text-slate-500">Welcome to Mosamukta AI • Financial Fraud Protection</p>
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900">{PAGE_TITLES[activeRoute]}</h1>
                </div>
              </div>

              <div
                role="group"
                aria-label="Language selector"
                className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200"
              >
                {langOptions.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setUiLang(opt.code)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      uiLang === opt.code
                        ? 'bg-white text-[#3A5A40] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigateTo('message')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold cursor-pointer transition"
              >
                <MessageSquareWarning className="w-3.5 h-3.5" />
                Check Message
              </button>
              <button
                type="button"
                onClick={() => navigateTo('link')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF3EE] hover:bg-[#E4EDE5] text-[#2C4430] text-xs font-semibold cursor-pointer transition"
              >
                <Link2 className="w-3.5 h-3.5" />
                Check Link
              </button>
              <button
                type="button"
                onClick={() => navigateTo('image')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF3EE] hover:bg-[#E4EDE5] text-[#2C4430] text-xs font-semibold cursor-pointer transition"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Upload Screenshot
              </button>
              <button
                type="button"
                onClick={() => navigateTo('combined')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition"
              >
                <Play className="w-3.5 h-3.5 text-[#4F6F52]" />
                Combined Analysis
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
          <Suspense
            fallback={
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Loading module...
              </div>
            }
          >
            {activeRoute === 'dashboard' && (
              <DashboardPage
                uiLang={uiLang}
                metrics={metrics}
                recentEntries={historyEntries}
                onNavigate={(p) => navigateTo(p)}
              />
            )}
            {activeRoute === 'message' && (
              <MessageChecker
                uiLang={uiLang}
                onAnalysisComplete={handleMessageAnalyzed}
              />
            )}
            {activeRoute === 'link' && (
              <LinkChecker
                uiLang={uiLang}
                onLinkAnalyzed={handleLinkAnalyzed}
              />
            )}
            {activeRoute === 'image' && (
              <ScreenshotOcr
                uiLang={uiLang}
                onImageAnalyzed={handleImageAnalyzed}
              />
            )}
            {activeRoute === 'combined' && (
              <CombinedAnalysisPage
                uiLang={uiLang}
                onCombinedAnalyzed={handleCombinedAnalyzed}
              />
            )}
            {activeRoute === 'feed' && <FeedPage />}
            {activeRoute === 'assistant' && <AiAssistantPage uiLang={uiLang} />}
            {activeRoute === 'app_verify' && <LoanAppVerifier uiLang={uiLang} />}
            {activeRoute === 'calculator' && <LoanCostAnalyzer uiLang={uiLang} />}
            {activeRoute === 'rescue' && <FraudRescueMode uiLang={uiLang} />}
            {activeRoute === 'history' && (
              <AnalysisHistoryPage entries={historyEntries} onClearHistory={handleClearHistory} />
            )}
            {activeRoute === 'settings' && (
              <SettingsPage
                uiLang={uiLang}
                onChangeUiLang={setUiLang}
                saveHistoryEnabled={saveHistoryEnabled}
                onToggleSaveHistory={setSaveHistoryEnabled}
                onClearHistory={handleClearHistory}
              />
            )}
          </Suspense>
        </main>

        <footer className="border-t border-slate-200 bg-white py-3.5 px-6 text-center text-xs text-slate-500">
          Mosamukta AI • Regional Financial Fraud Protection (AI assessment is an aid, not a guarantee)
        </footer>
      </div>
    </div>
  );
}

export default App;
