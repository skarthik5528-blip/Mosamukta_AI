import type { RiskCategory } from '../types/analysis';

export type DetectionType = 'message' | 'link' | 'image' | 'combined';
export type DetectionMethod = 'groq_text' | 'groq_vision' | 'groq_combined';

export interface AnalysisHistoryEntry {
  id: string;
  timestampIso: string;
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  detectionType: DetectionType;
  riskCategory: RiskCategory;
  detectedLanguage: string;
  indicatorScore: number;
  suspiciousUrlCount: number;
  detectionMethod: DetectionMethod;
  /** Short anonymized summary (never stores full private message text or image) */
  shortSummary: string;
}

export interface DashboardMetrics {
  messagesAnalyzed: number;
  highRiskMessages: number;
  suspiciousLinks: number;
  protectedSessions: number;
  mediumRiskAlerts: number;
  lowRiskResults: number;
  groqTextSessions: number;
  groqVisionSessions: number;
  dailyCounts: Array<{ label: string; count: number }>;
  monthlyCounts: Array<{ label: string; count: number }>;
  languageDistribution: Array<{ lang: string; count: number }>;
}

const STORAGE_KEY = 'mosamukta_groq_history_v1';

export function loadAnalysisHistory(): AnalysisHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnalysisHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveAnalysisHistory(entries: AnalysisHistoryEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAnalysisHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function computeDashboardMetrics(entries: AnalysisHistoryEntry[]): DashboardMetrics {
  let messagesAnalyzed = 0;
  let highRiskMessages = 0;
  let suspiciousLinks = 0;
  let mediumRiskAlerts = 0;
  let lowRiskResults = 0;
  let groqTextSessions = 0;
  let groqVisionSessions = 0;

  const dailyMap = new Map<string, number>();
  const monthlyMap = new Map<string, number>();
  const langMap = new Map<string, number>();

  for (const e of entries) {
    if (e.detectionType === 'message' || e.detectionType === 'combined') {
      messagesAnalyzed++;
    }
    if (e.riskCategory === 'HIGH') highRiskMessages++;
    if (e.riskCategory === 'MEDIUM') mediumRiskAlerts++;
    if (e.riskCategory === 'LOW') lowRiskResults++;
    suspiciousLinks += e.suspiciousUrlCount;

    if (e.detectionMethod === 'groq_vision') groqVisionSessions++;
    else groqTextSessions++;

    dailyMap.set(e.dateKey, (dailyMap.get(e.dateKey) || 0) + 1);
    monthlyMap.set(e.monthKey, (monthlyMap.get(e.monthKey) || 0) + 1);
    langMap.set(e.detectedLanguage, (langMap.get(e.detectedLanguage) || 0) + 1);
  }

  const dailyCounts = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-7)
    .map(([label, count]) => ({ label: label.slice(5), count }));

  const monthlyCounts = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([label, count]) => ({ label, count }));

  const languageDistribution = Array.from(langMap.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([lang, count]) => ({ lang, count }));

  return {
    messagesAnalyzed,
    highRiskMessages,
    suspiciousLinks,
    protectedSessions: entries.length,
    mediumRiskAlerts,
    lowRiskResults,
    groqTextSessions,
    groqVisionSessions,
    dailyCounts,
    monthlyCounts,
    languageDistribution,
  };
}
