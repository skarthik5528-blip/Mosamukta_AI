import React, { useState } from 'react';
import { ExternalLink, FileDown, PhoneCall, ShieldAlert } from 'lucide-react';
import { t } from '../i18n/translations';
import type { UILanguage } from '../types/analysis';

interface FraudRescueModeProps {
  uiLang: UILanguage;
}

export const FraudRescueMode: React.FC<FraudRescueModeProps> = ({ uiLang }) => {
  const [incidentType, setIncidentType] = useState('Advance Processing Fee Scam');
  const [dateTime, setDateTime] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [suspiciousUrl, setSuspiciousUrl] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [evidence, setEvidence] = useState('');

  const loadDemoIncident = () => {
    setIncidentType('Advance Processing Fee Scam');
    setDateTime('2026-12-19 10:30 AM');
    setAmount('2000');
    setPaymentMethod('UPI (Demo UTR: 999900001234)');
    setSuspiciousUrl('http://loan-verify-rbi.xyz/pay');
    setPhone('+91-90000-00000 (Synthetic Demo)');
    setDescription('Received synthetic loan approval SMS requesting Rs 2,000 processing fee prior to disbursement.');
    setEvidence('SMS screenshot and synthetic UPI transaction ID.');
  };

  const exportPdf = async () => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('LoanShield AI 2.0 — Cyber Fraud Incident Summary', 14, 20);
    doc.setFontSize(10);
    doc.text('Generated 100% locally on-device. Submit manually via cybercrime.gov.in or call 1930.', 14, 28);

    const lines = [
      `Incident Type: ${incidentType}`,
      `Date & Time: ${dateTime || 'Not specified'}`,
      `Amount Involved (INR): ${amount || '0'}`,
      `Payment Method: ${paymentMethod}`,
      `Suspicious URL: ${suspiciousUrl || 'None'}`,
      `Scammer Phone / Sender: ${phone || 'Not specified'}`,
      `Evidence Available: ${evidence || 'Not specified'}`,
      'Description:',
      ...(doc.splitTextToSize(description || 'No description provided.', 180) as string[]),
    ];

    let y = 40;
    for (const line of lines) {
      doc.text(line, 14, y);
      y += 7;
    }

    doc.save('loanshield-incident-report.pdf');
  };

  return (
    <div className="space-y-5">
      {/* Urgent Safety Banner */}
      <div className="rounded-2xl bg-rose-700 text-white p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <PhoneCall className="w-6 h-6 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base sm:text-lg font-bold">{t(uiLang, 'rescue_heading')}</h2>
            <p className="text-sm text-rose-100 mt-1">{t(uiLang, 'rescue_urgent_banner')}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href="https://cybercrime.gov.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-rose-800 font-bold text-xs hover:bg-rose-50 transition"
          >
            cybercrime.gov.in <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://www.rbi.org.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-800 text-white font-bold text-xs hover:bg-rose-900 transition"
          >
            rbi.org.in <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Incident Form */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">{t(uiLang, 'rescue_sub')}</p>
          <button
            type="button"
            onClick={loadDemoIncident}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            Fill Synthetic Demo Details
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_type')}</label>
            <select
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            >
              <option>Advance Processing Fee Scam</option>
              <option>OTP / UPI PIN Theft</option>
              <option>Fake Loan App Harassment</option>
              <option>Phishing Link / Identity Impersonation</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_datetime')}</label>
            <input
              type="text"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              placeholder="e.g. 2026-12-19 10:30 AM"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_amount')}</label>
            <input
              type="text"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 2000"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_method')}</label>
            <input
              type="text"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_url')}</label>
            <input
              type="text"
              value={suspiciousUrl}
              onChange={(e) => setSuspiciousUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_phone')}</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_evidence')}</label>
            <input
              type="text"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t(uiLang, 'rescue_desc')}</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-slate-400" />
            {t(uiLang, 'rescue_disclaimer')}
          </p>
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm transition cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            {t(uiLang, 'btn_export_pdf')}
          </button>
        </div>
      </div>
    </div>
  );
};
