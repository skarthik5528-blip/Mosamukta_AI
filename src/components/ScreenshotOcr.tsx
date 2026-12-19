import React, { useState } from 'react';
import { AlertTriangle, Image as ImageIcon, Loader2, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react';
import { analyzeImageWithGroqApi } from '../services/groqClient';
import { runMultilingualOcr, type OcrScriptOption } from '../services/ocrService';
import type { GroqImageAnalysisResponse, UILanguage } from '../types/analysis';

interface ScreenshotOcrProps {
  uiLang: UILanguage;
  onImageAnalyzed?: (result: GroqImageAnalysisResponse) => void;
}

const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const ScreenshotOcr: React.FC<ScreenshotOcrProps> = ({
  uiLang,
  onImageAnalyzed,
}) => {
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [ocrMode, setOcrMode] = useState<'none' | OcrScriptOption>('none');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<GroqImageAnalysisResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setResult(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setErrorMsg('Unsupported file format. Please upload a PNG, JPEG, or WEBP screenshot.');
      setPreviewDataUrl('');
      return;
    }

    if (file.size > MAX_BYTES) {
      setErrorMsg('Image exceeds 4 MB limit. Please upload a smaller screenshot.');
      setPreviewDataUrl('');
      return;
    }

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!previewDataUrl) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setResult(null);
    try {
      let ocrHint: string | undefined;
      if (ocrMode !== 'none') {
        try {
          const ocr = await runMultilingualOcr(previewDataUrl, ocrMode);
          if (ocr.text) {
            ocrHint = ocr.lowConfidenceWarning
              ? `[Low confidence OCR (${ocr.confidence}%)]: ${ocr.text}`
              : ocr.text;
          }
        } catch {
          // Proceed with Groq Vision directly if local OCR fails
        }
      }
      const res = await analyzeImageWithGroqApi(previewDataUrl, uiLang, ocrHint);
      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Groq Vision analysis unavailable.');
        return;
      }
      setResult(res.data);
      onImageAnalyzed?.(res.data);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Image &amp; Screenshot Scanner
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Upload WhatsApp, SMS, loan ad, payment request, or QR-code screenshots for direct AI vision analysis (max 4 MB, PNG/JPEG/WEBP).
          </p>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed border-slate-300 bg-[#F8FAF9] hover:bg-[#EEF3EE]/60 hover:border-[#4F6F52] px-4 py-6 text-sm font-medium text-slate-700 cursor-pointer transition">
          <ImageIcon className="w-7 h-7 text-[#4F6F52]" />
          <span>{fileName ? `Selected: ${fileName}` : 'Choose Screenshot Image (PNG, JPEG, WEBP • Max 4 MB)'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {previewDataUrl && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex justify-center">
              <img
                src={previewDataUrl}
                alt="Uploaded screenshot preview"
                className="max-h-72 rounded-lg object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <label className="font-semibold text-slate-600">OCR Assist:</label>
                <select
                  value={ocrMode}
                  onChange={(e) => setOcrMode(e.target.value as 'none' | OcrScriptOption)}
                  className="rounded-lg border border-slate-300 bg-[#F8FAF9] px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-[#4F6F52]"
                >
                  <option value="none">AI Vision Only</option>
                  <option value="eng">Vision + OCR (English)</option>
                  <option value="eng+kan">Vision + OCR (Kannada)</option>
                  <option value="eng+hin">Vision + OCR (Hindi)</option>
                  <option value="eng+tam">Vision + OCR (Tamil)</option>
                  <option value="eng+tel">Vision + OCR (Telugu)</option>
                </select>
              </div>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => void handleAnalyze()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white font-bold text-sm disabled:opacity-50 transition cursor-pointer"
              >
                {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isAnalyzing ? 'Analyzing Screenshot...' : 'ANALYZE IMAGE'}
              </button>
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <strong>Image Analysis Error:</strong> {errorMsg}
        </div>
      )}

      {result && !result.is_financial_relevant && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-900">
              Image Category: {result.image_category}
            </span>
            <span className="text-xs font-semibold text-[#3A5A40]">Mosamukta AI Vision</span>
          </div>
          {result.image_description && (
            <p className="text-sm text-slate-700 bg-[#F8FAF9] p-3 rounded-xl border border-slate-200">
              <strong>Observed Content:</strong> {result.image_description}
            </p>
          )}
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
            {result.explanation}
          </p>
        </div>
      )}

      {result && result.is_financial_relevant && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {result.risk_level === 'HIGH' ? (
                <ShieldAlert className="w-6 h-6 text-rose-600" />
              ) : result.risk_level === 'MEDIUM' ? (
                <AlertTriangle className="w-6 h-6 text-amber-600" />
              ) : (
                <ShieldCheck className="w-6 h-6 text-[#4F6F52]" />
              )}
              <span className="text-base font-bold text-slate-900">Risk Level: {result.risk_level}</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <span className="text-[#3A5A40]">Mosamukta AI Vision</span>
              <span>Language: {result.language}</span>
              <span>Score: {result.risk_score}/100</span>
            </div>
          </div>

          {result.image_description && (
            <p className="text-sm text-slate-700 bg-[#F8FAF9] p-3 rounded-xl border border-slate-200">
              <strong>Visual Summary:</strong> {result.image_description}
            </p>
          )}

          {result.extracted_text && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
                Extracted Visible Text
              </h3>
              <pre className="whitespace-pre-wrap text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl p-3 font-sans text-slate-800">
                {result.extracted_text}
              </pre>
            </div>
          )}

          <p className="text-sm text-slate-700">
            <strong>Explanation:</strong> {result.explanation}
          </p>

          {(result.detected_threats.length > 0 || result.suspicious_elements.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.detected_threats.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-900 mb-1.5">Detected Threats</h3>
                  <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                    {result.detected_threats.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              {result.suspicious_elements.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-slate-900 mb-1.5">Suspicious Visual Elements</h3>
                  <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                    {result.suspicious_elements.map((el, i) => (
                      <li key={i}>{el}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {result.recommended_actions.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-1.5">Recommended Safe Actions</h3>
              <ul className="space-y-1 text-sm text-slate-700 list-disc pl-5">
                {result.recommended_actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
            <strong>Limitations:</strong> {result.limitations.join(' • ')}
          </p>
        </div>
      )}
    </div>
  );
};
