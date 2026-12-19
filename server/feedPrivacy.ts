/**
 * Sensitive information & PII detector for Feed posts and comments.
 * Prevents users from accidentally publishing OTPs, UPI PINs, Aadhaar, PAN,
 * full bank account numbers, UPI IDs, or private phone numbers.
 */

export interface SensitiveCheckResult {
  hasSensitiveData: boolean;
  reasons: string[];
}

const SENSITIVE_PATTERNS: Array<{ rx: RegExp; reason: string }> = [
  {
    rx: /\b(otp|one\s*time\s*password|upi\s*pin|atm\s*pin|mpin|cvv|password)\b(?:\s*(?:is|was|:|=|-))?\s*\d{4,8}\b/i,
    reason: 'Appears to contain an OTP, PIN, CVV, or password.',
  },
  {
    rx: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/,
    reason: 'Appears to contain a 12-digit Aadhaar-like number.',
  },
  {
    rx: /\b[A-Z]{5}\d{4}[A-Z]\b/,
    reason: 'Appears to contain a PAN card number.',
  },
  {
    rx: /\b[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}\b/,
    reason: 'Appears to contain a UPI ID or email address.',
  },
  {
    rx: /(?:\+91[\s-]?)?\b[6-9]\d{9}\b/,
    reason: 'Appears to contain a 10-digit mobile phone number.',
  },
  {
    rx: /\b\d{11,18}\b/,
    reason: 'Appears to contain a full bank account number.',
  },
];

export function detectSensitivePii(text: string): SensitiveCheckResult {
  if (!text) return { hasSensitiveData: false, reasons: [] };
  const reasons: string[] = [];
  for (const { rx, reason } of SENSITIVE_PATTERNS) {
    if (rx.test(text)) {
      reasons.push(reason);
    }
  }
  return {
    hasSensitiveData: reasons.length > 0,
    reasons,
  };
}
