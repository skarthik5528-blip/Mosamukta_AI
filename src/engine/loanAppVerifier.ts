import { LOAN_APP_REFERENCE_DATASET } from '../data/loanAppsReference';
import type { LoanAppReferenceRecord } from '../types/analysis';

export type AppVerificationStatus =
  | 'MATCH FOUND'
  | 'MISMATCH DETECTED'
  | 'NOT FOUND'
  | 'VERIFICATION UNAVAILABLE';

export interface LoanAppVerificationInput {
  appName: string;
  developerName: string;
  claimedLender: string;
  storeUrl: string;
}

export interface LoanAppVerificationResult {
  status: AppVerificationStatus;
  matchedRecord: LoanAppReferenceRecord | null;
  findingsKeys: string[];
}

function norm(v: string): string {
  return v.trim().toLowerCase().replace(/\s+/g, ' ');
}

function tokenOverlap(a: string, b: string): number {
  const sa = new Set(norm(a).split(' ').filter(Boolean));
  const sb = new Set(norm(b).split(' ').filter(Boolean));
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  sa.forEach((t) => {
    if (sb.has(t)) inter++;
  });
  return inter / Math.max(sa.size, sb.size);
}

export function verifyLoanApp(input: LoanAppVerificationInput): LoanAppVerificationResult {
  const appName = norm(input.appName);
  const devName = norm(input.developerName);
  const lender = norm(input.claimedLender);
  const storeUrl = input.storeUrl.trim();

  if (!appName) {
    return {
      status: 'VERIFICATION UNAVAILABLE',
      matchedRecord: null,
      findingsKeys: ['app_ver_missing_name'],
    };
  }

  const findingsKeys: string[] = [];

  if (storeUrl && !/play\.google\.com|apps\.apple\.com/i.test(storeUrl)) {
    findingsKeys.push('app_ver_unofficial_store');
  }

  let bestMatch: LoanAppReferenceRecord | null = null;
  let bestScore = 0;

  for (const rec of LOAN_APP_REFERENCE_DATASET) {
    const recApp = norm(rec.appName);
    if (recApp === appName) {
      bestMatch = rec;
      bestScore = 1;
      break;
    }
    const sim = tokenOverlap(appName, recApp);
    if (sim >= 0.5 && sim > bestScore) {
      bestMatch = rec;
      bestScore = sim;
    }
  }

  if (!bestMatch) {
    findingsKeys.push('app_ver_not_in_local_set');
    if (!devName || !lender) findingsKeys.push('app_ver_incomplete_fields');
    return {
      status: findingsKeys.includes('app_ver_unofficial_store') ? 'MISMATCH DETECTED' : 'NOT FOUND',
      matchedRecord: null,
      findingsKeys,
    };
  }

  let hasMismatch = false;

  if (bestScore < 1) {
    findingsKeys.push('app_ver_similar_name');
  }

  if (devName && norm(bestMatch.developerName) !== devName && tokenOverlap(devName, bestMatch.developerName) < 0.6) {
    hasMismatch = true;
    findingsKeys.push('app_ver_dev_mismatch');
  }

  if (lender && norm(bestMatch.claimedLender) !== lender && tokenOverlap(lender, bestMatch.claimedLender) < 0.5) {
    hasMismatch = true;
    findingsKeys.push('app_ver_lender_mismatch');
  }

  if (!devName || !lender) {
    findingsKeys.push('app_ver_incomplete_fields');
  }

  if (findingsKeys.includes('app_ver_unofficial_store')) {
    hasMismatch = true;
  }

  const status: AppVerificationStatus = hasMismatch ? 'MISMATCH DETECTED' : 'MATCH FOUND';
  if (status === 'MATCH FOUND') {
    findingsKeys.push('app_ver_match_disclaimer');
  }

  return {
    status,
    matchedRecord: bestMatch,
    findingsKeys,
  };
}
