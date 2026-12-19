import type { LoanAppReferenceRecord } from '../types/analysis';

/**
 * Local synthetic & reference dataset for Smart Loan App Verification.
 * Clearly disclosed in UI: a match in this local reference dataset is NOT an RBI endorsement.
 */
export const LOAN_APP_REFERENCE_DATASET: LoanAppReferenceRecord[] = [
  {
    id: 'ref_1',
    appName: 'YONO SBI',
    developerName: 'State Bank of India',
    claimedLender: 'State Bank of India',
    officialStoreDomain: 'play.google.com',
    rbiRegisteredLenderName: 'State Bank of India (Public Sector Bank)',
    isSyntheticRecord: false,
    notes: 'Official banking application of State Bank of India.',
  },
  {
    id: 'ref_2',
    appName: 'Bajaj Finserv',
    developerName: 'Bajaj Finance Limited',
    claimedLender: 'Bajaj Finance Ltd',
    officialStoreDomain: 'play.google.com',
    rbiRegisteredLenderName: 'Bajaj Finance Limited (NBFC-ICC)',
    isSyntheticRecord: false,
    notes: 'Official NBFC application.',
  },
  {
    id: 'ref_3',
    appName: 'KreditBee',
    developerName: 'Finnovation Tech Solutions Pvt Ltd',
    claimedLender: 'Krazybee Services Pvt Ltd',
    officialStoreDomain: 'play.google.com',
    rbiRegisteredLenderName: 'Krazybee Services Private Limited (NBFC)',
    isSyntheticRecord: false,
    notes: 'Verify lending partner disclosure inside app.',
  },
  {
    id: 'syn_1',
    appName: 'Karnataka Gramin Mitra Loan (Demo)',
    developerName: 'Gramin Digital FinTech Pvt Ltd',
    claimedLender: 'Gramin Mitra NBFC Ltd',
    officialStoreDomain: 'play.google.com',
    rbiRegisteredLenderName: 'Synthetic Demo Record — Verify on RBI Sachet',
    isSyntheticRecord: true,
    notes: 'Synthetic demonstration record for testing exact match & mismatch detection.',
  },
];
