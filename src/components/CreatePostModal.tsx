import React, { useState } from 'react';
import {
  AlertTriangle,
  Image as ImageIcon,
  Loader2,
  Save,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  analyzeStoryWithAi,
  createFeedPost,
  FEED_CATEGORIES,
  FEED_CONTACT_METHODS,
  type ContactMethod,
  type FeedAiAnalysis,
  type FraudCategory,
  type PublicFeedPost,
} from '../services/feedClient';

interface CreatePostModalProps {
  onPublished: (post: PublicFeedPost) => void;
  onClose: () => void;
}

const DRAFT_KEY = 'mosamukta_feed_draft_v1';
const MAX_IMG_BYTES = 4 * 1024 * 1024;

interface DraftState {
  title: string;
  description: string;
  category: FraudCategory;
  contactMethod: ContactMethod;
  incidentDate: string;
  city: string;
  state: string;
  lossAmount: string;
  advice: string;
  anonymous: boolean;
}

function loadDraft(): DraftState {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      return JSON.parse(raw) as DraftState;
    }
  } catch {
    // Ignore
  }
  return {
    title: '',
    description: '',
    category: 'Loan Scams',
    contactMethod: 'WhatsApp',
    incidentDate: '',
    city: '',
    state: '',
    lossAmount: '',
    advice: '',
    anonymous: true,
  };
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({ onPublished, onClose }) => {
  const initial = loadDraft();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [category, setCategory] = useState<FraudCategory>(initial.category);
  const [contactMethod, setContactMethod] = useState<ContactMethod>(initial.contactMethod);
  const [incidentDate, setIncidentDate] = useState(initial.incidentDate);
  const [city, setCity] = useState(initial.city);
  const [state, setState] = useState(initial.state);
  const [lossAmount, setLossAmount] = useState(initial.lossAmount);
  const [advice, setAdvice] = useState(initial.advice);
  const [anonymous, setAnonymous] = useState(initial.anonymous);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);

  const [aiAnalysis, setAiAnalysis] = useState<FeedAiAnalysis | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setStatusMsg({ ok: false, text: 'Unsupported image format. Use PNG, JPEG, or WEBP.' });
      return;
    }
    if (file.size > MAX_IMG_BYTES) {
      setStatusMsg({ ok: false, text: 'Image exceeds 4 MB size limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMediaUrls((prev) => [...prev.slice(0, 1), reader.result as string]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          title,
          description,
          category,
          contactMethod,
          incidentDate,
          city,
          state,
          lossAmount,
          advice,
          anonymous,
        })
      );
      setStatusMsg({ ok: true, text: 'Draft saved locally in your browser.' });
    } catch {
      setStatusMsg({ ok: false, text: 'Could not save draft locally.' });
    }
  };

  const handleAiAnalyze = async () => {
    setStatusMsg(null);
    setIsAnalyzingAi(true);
    try {
      const res = await analyzeStoryWithAi({
        title,
        description,
        contact_method: contactMethod,
      });
      if (!res.ok || !res.data) {
        setStatusMsg({ ok: false, text: res.error || 'AI story analysis unavailable.' });
        return;
      }
      setAiAnalysis(res.data);
      const matchedCat = FEED_CATEGORIES.find((c) => c === res.data?.suggested_category);
      if (matchedCat && matchedCat !== 'All Posts') {
        setCategory(matchedCat);
      }
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (title.trim().length < 4 || description.trim().length < 15) {
      setStatusMsg({
        ok: false,
        text: 'Please enter a title (at least 4 characters) and describe what happened (at least 15 characters).',
      });
      return;
    }

    setIsPublishing(true);
    try {
      const res = await createFeedPost({
        title: title.trim(),
        description: description.trim(),
        category,
        contact_method: contactMethod,
        incident_date: incidentDate,
        city: city.trim(),
        state: state.trim(),
        loss_amount: lossAmount ? Number(lossAmount) : undefined,
        advice: advice.trim(),
        anonymous,
        media_urls: mediaUrls,
        ai_summary: aiAnalysis?.ai_summary,
      });

      if (!res.ok || !res.post) {
        setStatusMsg({ ok: false, text: res.error || 'Failed to publish post.' });
        return;
      }

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore
      }
      onPublished(res.post);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Fraud Awareness Post"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Share a Fraud Experience</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handlePublish(e)} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Never include OTPs, UPI PINs, passwords, Aadhaar/PAN, full bank account numbers, or private phone numbers. Blur sensitive details in screenshots before uploading.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Post Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Fake Loan Approval Message"
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3.5 py-2.5 text-sm outline-none focus:bg-white focus:border-[#4F6F52]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Describe What Happened *
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain how the fraudster contacted you, what they asked for, and warning signs..."
              className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] p-3.5 text-sm outline-none focus:bg-white focus:border-[#4F6F52]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fraud Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FraudCategory)}
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2.5 text-sm outline-none focus:border-[#4F6F52]"
              >
                {FEED_CATEGORIES.filter((c) => c !== 'All Posts').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                How Fraudster Contacted You
              </label>
              <select
                value={contactMethod}
                onChange={(e) => setContactMethod(e.target.value as ContactMethod)}
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2.5 text-sm outline-none focus:border-[#4F6F52]"
              >
                {FEED_CONTACT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Approximate Date
              </label>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City (Optional)</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru"
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State (Optional)</label>
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="e.g. Karnataka"
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Financial Loss ₹ (Optional)
              </label>
              <input
                type="number"
                min={0}
                value={lossAmount}
                onChange={(e) => setLossAmount(e.target.value)}
                placeholder="e.g. 1500"
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Warning / Advice for Others (Optional)
              </label>
              <input
                type="text"
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                placeholder="e.g. Never pay upfront fees"
                className="w-full rounded-xl border border-slate-300 bg-[#F8FAF9] px-3 py-2 text-sm outline-none focus:border-[#4F6F52]"
              />
            </div>
          </div>

          {/* Image Upload & Preview */}
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-[#F8FAF9] hover:bg-[#EEF3EE] text-xs font-semibold text-slate-700 cursor-pointer">
              <ImageIcon className="w-4 h-4 text-[#4F6F52]" />
              <span>Upload Supporting Screenshot (PNG/JPEG/WEBP • Max 4 MB)</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>

            {mediaUrls.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {mediaUrls.map((url, idx) => (
                  <div key={idx} className="relative rounded-xl border border-slate-200 p-1 bg-slate-50">
                    <img src={url} alt={`Upload ${idx + 1}`} className="h-24 rounded-lg object-contain" />
                    <button
                      type="button"
                      aria-label="Remove uploaded image"
                      onClick={() => setMediaUrls((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Analyse My Story with AI */}
          <div className="p-3.5 rounded-xl bg-[#F4F7F4] border border-[#C8DAC9] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#2C4430] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#4F6F52]" />
                Optional AI Safety Insight
              </span>
              <button
                type="button"
                disabled={isAnalyzingAi || description.trim().length < 15}
                onClick={() => void handleAiAnalyze()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {isAnalyzingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Analyse My Story with AI
              </button>
            </div>
            {aiAnalysis && (
              <div className="text-xs text-slate-700 space-y-1 bg-white p-3 rounded-lg border border-slate-200">
                <p className="font-semibold text-[#2C4430]">{aiAnalysis.ai_summary}</p>
                {aiAnalysis.evidence_to_preserve.length > 0 && (
                  <p>
                    <strong>Evidence to preserve:</strong> {aiAnalysis.evidence_to_preserve.join(', ')}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">{aiAnalysis.disclaimer}</p>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
              className="w-4 h-4 accent-[#4F6F52]"
            />
            <span>Post anonymously (hide my display name publicly)</span>
          </label>

          {statusMsg && (
            <div
              role="alert"
              className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                statusMsg.ok
                  ? 'bg-[#EEF3EE] border-[#C8DAC9] text-[#2C4430]'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {!statusMsg.ok && <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Draft
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPublishing}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {isPublishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Publish Post
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
