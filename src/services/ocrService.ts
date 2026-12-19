import type { UILanguage } from '../types/analysis';

export type OcrScriptOption = 'eng' | 'eng+kan' | 'eng+hin' | 'eng+tam' | 'eng+tel';

export const UI_LANG_TO_OCR: Record<UILanguage, OcrScriptOption> = {
  en: 'eng',
  kn: 'eng+kan',
  hi: 'eng+hin',
  ta: 'eng+tam',
  te: 'eng+tel',
};

export interface MultilingualOcrResult {
  text: string;
  confidence: number;
  lowConfidenceWarning: boolean;
  languageUsed: OcrScriptOption;
}

export async function runMultilingualOcr(
  imageInput: File | Blob | string,
  ocrLang: OcrScriptOption = 'eng',
  onProgress?: (pct: number) => void
): Promise<MultilingualOcrResult> {
  const { createWorker } = await import('tesseract.js');
  const isBlob = typeof imageInput !== 'string';
  const targetUrl = isBlob ? URL.createObjectURL(imageInput) : imageInput;

  try {
    const worker = await createWorker(ocrLang, 1, {
      logger: (m) => {
        if (onProgress && typeof m.progress === 'number') {
          onProgress(Math.round(m.progress * 100));
        }
      },
    });

    const { data } = await worker.recognize(targetUrl);
    await worker.terminate();

    const cleanedText = (data.text || '').trim();
    const confidence = Math.round(data.confidence || 0);

    return {
      text: cleanedText,
      confidence,
      lowConfidenceWarning: confidence < 65 || cleanedText.length < 10,
      languageUsed: ocrLang,
    };
  } finally {
    if (isBlob) {
      URL.revokeObjectURL(targetUrl);
    }
  }
}
