export type UILanguage = 'en' | 'kn' | 'hi' | 'te' | 'ta';

export type RiskCategory = 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';

export interface GroqMessageAnalysisResponse {
  risk_level: RiskCategory;
  risk_score: number;
  language: string;
  summary: string;
  detected_threats: string[];
  suspicious_phrases: string[];
  reasoning: string[];
  recommended_actions: string[];
  limitations: string[];
  model: string;
  analysis_type: 'GROQ_MESSAGE';
}

export interface GroqLinkAnalysisResponse {
  risk_level: RiskCategory;
  risk_score: number;
  domain: string;
  suspicious_indicators: string[];
  brand_impersonation: string[];
  explanation: string;
  recommended_actions: string[];
  limitations: string[];
  model?: string;
  analysis_type: 'GROQ_LINK';
}

export type ImageCategory =
  | 'FINANCIAL_MESSAGE_SCREENSHOT'
  | 'BANK_TRANSACTION_SCREENSHOT'
  | 'LOAN_ADVERTISEMENT'
  | 'LOAN_DOCUMENT'
  | 'PAYMENT_SCREENSHOT'
  | 'PHISHING_OR_SCAM_SCREENSHOT'
  | 'PERSONAL_PHOTOGRAPH'
  | 'GENERAL_PHOTOGRAPH'
  | 'DOCUMENT'
  | 'OTHER'
  | 'UNCLEAR';

export interface GroqImageAnalysisResponse {
  risk_level: RiskCategory;
  risk_score: number;
  image_category: ImageCategory;
  is_financial_relevant: boolean;
  extracted_text: string;
  language: string;
  image_description: string;
  detected_threats: string[];
  suspicious_elements: string[];
  explanation: string;
  recommended_actions: string[];
  limitations: string[];
  model?: string;
  analysis_type: 'GROQ_IMAGE';
}

export interface GroqCombinedAnalysisResponse {
  risk_level: RiskCategory;
  risk_score: number;
  language: string;
  summary: string;
  relationship_explanation: string;
  message_evidence: string[];
  link_evidence: string[];
  image_evidence: string[];
  recommended_actions: string[];
  limitations: string[];
  model: string;
  analysis_type: 'GROQ_COMBINED';
}

export interface DemoMessageItem {
  id: string;
  titleKey: string;
  languageLabel: string;
  category: 'scam' | 'legitimate' | 'awareness' | 'mixed';
  text: string;
}

export interface LoanAppReferenceRecord {
  id: string;
  appName: string;
  developerName: string;
  claimedLender: string;
  officialStoreDomain: string;
  rbiRegisteredLenderName: string;
  isSyntheticRecord: boolean;
  notes: string;
}
