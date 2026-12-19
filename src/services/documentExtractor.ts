import { runMultilingualOcr, UI_LANG_TO_OCR } from './ocrService';
import type { UILanguage } from '../types/analysis';

export interface ExtractedDocument {
  fileName: string;
  fileType: 'PDF' | 'DOCX' | 'TXT';
  fileSizeBytes: number;
  extractedText: string;
  truncated: boolean;
  ocrUsed?: boolean;
}

const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_EXTRACTED_CHARS = 12000;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function extractDocumentText(
  file: File,
  uiLang: UILanguage = 'en'
): Promise<ExtractedDocument> {
  if (file.size > MAX_DOC_BYTES) {
    throw new Error('Document exceeds the 5 MB size limit.');
  }

  const lowerName = file.name.toLowerCase();
  let fileType: ExtractedDocument['fileType'] | null = null;
  if (lowerName.endsWith('.txt') || file.type === 'text/plain') fileType = 'TXT';
  else if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') fileType = 'PDF';
  else if (
    lowerName.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    fileType = 'DOCX';
  }

  if (!fileType) {
    throw new Error('Unsupported document format. Please upload a PDF, DOCX, or TXT file.');
  }

  let rawText = '';
  let ocrUsed = false;

  if (fileType === 'TXT') {
    const buf = await file.arrayBuffer();
    rawText = new TextDecoder('utf-8').decode(buf);
  } else if (fileType === 'DOCX') {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    rawText = res.value || '';
  } else if (fileType === 'PDF') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const maxPages = Math.min(pdf.numPages, 20);
    const pageTexts: string[] = [];

    for (let i = 1; i <= maxPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      pageTexts.push(strings.join(' '));
    }
    rawText = pageTexts.join('\n\n').trim();

    // Scanned PDF fallback: render first 2 pages to canvas & run local multilingual OCR
    if (!rawText && typeof document !== 'undefined') {
      const ocrPages = Math.min(pdf.numPages, 2);
      const ocrResults: string[] = [];
      for (let i = 1; i <= ocrPages; i++) {
        try {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await page.render({ canvasContext: ctx, viewport, canvas }).promise;
            const dataUrl = canvas.toDataURL('image/png');
            const ocr = await runMultilingualOcr(dataUrl, UI_LANG_TO_OCR[uiLang] || 'eng');
            if (ocr.text) {
              ocrResults.push(
                ocr.lowConfidenceWarning
                  ? `[Uncertain OCR p.${i}]: ${ocr.text}`
                  : ocr.text
              );
            }
          }
        } catch {
          // Continue if a page fails to render/OCR
        }
      }
      if (ocrResults.length > 0) {
        rawText = ocrResults.join('\n\n');
        ocrUsed = true;
      }
    }
  }

  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) {
    if (fileType === 'PDF') {
      throw new Error(
        'No readable text was found in this scanned PDF. Please upload a clear screenshot of the page instead.'
      );
    }
    throw new Error('No readable text could be extracted from this document.');
  }

  const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
  return {
    fileName: file.name,
    fileType,
    fileSizeBytes: file.size,
    extractedText: truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned,
    truncated,
    ocrUsed,
  };
}
