export interface LoanCostInput {
  advertisedAmount: number;
  actualReceived: number;
  processingFee: number;
  additionalCharges: number;
  repaymentAmount: number;
  durationDays: number;
  installments: number;
}

export interface LoanCostResult {
  isValid: boolean;
  errorKey?: string;
  netReceived: number;
  totalRepayment: number;
  upfrontDeductions: number;
  totalBorrowingCost: number;
  costPercentage: number;
  annualizedRatePercent: number | null;
  aprPercent: number | null;
  isShortPeriodWarning: boolean;
  isPredatoryCostWarning: boolean;
}

function computePeriodicIrr(netDisbursed: number, installmentPayment: number, periods: number): number | null {
  if (netDisbursed <= 0 || installmentPayment <= 0 || periods < 2) return null;
  if (installmentPayment * periods <= netDisbursed) return 0;

  let r = 0.05;
  for (let iter = 0; iter < 60; iter++) {
    let f = -netDisbursed;
    let df = 0;
    for (let t = 1; t <= periods; t++) {
      const denom = Math.pow(1 + r, t);
      f += installmentPayment / denom;
      df -= (t * installmentPayment) / Math.pow(1 + r, t + 1);
    }
    if (Math.abs(f) < 1e-7) break;
    if (Math.abs(df) < 1e-10) return null;
    const nextR = r - f / df;
    if (!Number.isFinite(nextR) || nextR <= -0.99 || nextR > 10) return null;
    r = nextR;
  }
  return r;
}

export function calculateLoanCost(input: LoanCostInput): LoanCostResult {
  const {
    advertisedAmount,
    actualReceived,
    processingFee,
    additionalCharges,
    repaymentAmount,
    durationDays,
    installments,
  } = input;

  if (
    advertisedAmount <= 0 ||
    actualReceived <= 0 ||
    repaymentAmount <= 0 ||
    durationDays <= 0 ||
    installments < 1 ||
    processingFee < 0 ||
    additionalCharges < 0
  ) {
    return {
      isValid: false,
      errorKey: 'calc_invalid_inputs',
      netReceived: 0,
      totalRepayment: 0,
      upfrontDeductions: 0,
      totalBorrowingCost: 0,
      costPercentage: 0,
      annualizedRatePercent: null,
      aprPercent: null,
      isShortPeriodWarning: false,
      isPredatoryCostWarning: false,
    };
  }

  const upfrontDeductions = Math.max(0, advertisedAmount - actualReceived) + processingFee + additionalCharges;
  const netReceived = Math.max(1, actualReceived - processingFee - additionalCharges);
  const totalRepayment = repaymentAmount;
  const totalBorrowingCost = Math.max(0, totalRepayment - netReceived);
  const costPercentage = Number(((totalBorrowingCost / netReceived) * 100).toFixed(2));

  // Do NOT mislabel short-period (< 30 days) borrowing costs as APR
  const isShortPeriodWarning = durationDays < 30;
  let annualizedRatePercent: number | null = null;
  let aprPercent: number | null = null;

  if (!isShortPeriodWarning) {
    const simpleAnnual = (totalBorrowingCost / netReceived) * (365 / durationDays) * 100;
    annualizedRatePercent = Number(simpleAnnual.toFixed(2));

    if (installments >= 2) {
      const paymentPerInstallment = totalRepayment / installments;
      const periodIrr = computePeriodicIrr(netReceived, paymentPerInstallment, installments);
      if (periodIrr !== null) {
        const periodsPerYear = (365 / durationDays) * installments;
        aprPercent = Number((periodIrr * periodsPerYear * 100).toFixed(2));
      }
    }
  }

  const isPredatoryCostWarning = costPercentage >= 25 || (annualizedRatePercent !== null && annualizedRatePercent >= 60);

  return {
    isValid: true,
    netReceived: Number(netReceived.toFixed(2)),
    totalRepayment: Number(totalRepayment.toFixed(2)),
    upfrontDeductions: Number(upfrontDeductions.toFixed(2)),
    totalBorrowingCost: Number(totalBorrowingCost.toFixed(2)),
    costPercentage,
    annualizedRatePercent,
    aprPercent,
    isShortPeriodWarning,
    isPredatoryCostWarning,
  };
}
