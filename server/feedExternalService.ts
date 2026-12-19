import { callGroqChat, getConfiguredModels, isGroqKeyConfigured } from './groqService.js';
import type { FraudCategory } from './feedStore.js';

export type FeedSourcePlatform = 'Google / News' | 'Instagram';

export interface ExternalFeedItem {
  id: string;
  title: string;
  description: string;
  category: FraudCategory;
  source_platform: FeedSourcePlatform;
  source_name: string;
  source_type: 'Official Alert' | 'News Report' | 'Public Social Post';
  original_url: string;
  thumbnail_url?: string;
  published_at: string;
  retrieved_at: string;
  ai_summary?: string;
  is_external: true;
}

export interface ExternalSourceStatus {
  configured: boolean;
  ok: boolean;
  itemCount: number;
  error?: string;
}

export interface ExternalFeedResponse {
  items: ExternalFeedItem[];
  googleStatus: ExternalSourceStatus;
  instagramStatus: ExternalSourceStatus;
  lastRefreshedAt: string | null;
  fromCache: boolean;
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const GOOGLE_CUSTOM_SEARCH_URL = 'https://www.googleapis.com/customsearch/v1';
const INSTAGRAM_GRAPH_URL = 'https://graph.instagram.com/v21.0';

const FRAUD_SEARCH_QUERIES = [
  'India RBI cybercrime UPI fake loan digital arrest scam alert',
  'Karnataka cybercrime online fraud investment job phishing warning',
];

function classifyFraudCategoryHeuristic(text: string): FraudCategory {
  const lower = text.toLowerCase();
  if (/\bupi\b|phonepe|gpay|paytm/.test(lower)) return 'UPI Scams';
  if (/\bloan\b|nbfc|emi|processing fee/.test(lower)) return 'Loan Scams';
  if (/\bjob\b|work from home|task scam|recruitment/.test(lower)) return 'Job Scams';
  if (/invest|crypto|trading|stock tip|ponzi/.test(lower)) return 'Investment Scams';
  if (/digital arrest|courier|cbi|ncb|customs/.test(lower)) return 'Digital Arrest Scams';
  if (/phishing|lookalike|fake link|smishing/.test(lower)) return 'Phishing';
  if (/bank|kyc|rbi|account block|otp/.test(lower)) return 'Banking Fraud';
  if (/instagram|facebook|whatsapp|telegram/.test(lower)) return 'Social Media Scams';
  return 'Other Cyber Frauds';
}

function normalizeDedupeKey(url: string, title: string): string {
  const cleanUrl = url.trim().toLowerCase().replace(/\/+$/, '').split('#')[0];
  if (cleanUrl) return `u:${cleanUrl}`;
  return `t:${title.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

async function enrichWithGroqSummary(
  items: ExternalFeedItem[],
  fetchImpl: typeof fetch
): Promise<ExternalFeedItem[]> {
  if (!isGroqKeyConfigured() || items.length === 0) return items;

  const { textModel } = getConfiguredModels();
  const sample = items.slice(0, 6).map((it, idx) => ({
    index: idx,
    title: it.title,
    description: it.description,
    source: it.source_name,
  }));

  const res = await callGroqChat(
    textModel,
    [
      {
        role: 'system',
        content: `You are Mosamukta AI. Classify each fraud news/awareness item into one category ("UPI Scams", "Loan Scams", "Job Scams", "Investment Scams", "Banking Fraud", "Phishing", "Digital Arrest Scams", "Other Cyber Frauds") and write a concise 1-sentence prevention insight.
Respond ONLY with valid JSON: { "items": [ { "index": 0, "category": "...", "ai_summary": "..." } ] }`,
      },
      { role: 'user', content: JSON.stringify(sample) },
    ],
    { timeoutMs: 12000, maxTokens: 500, jsonMode: true },
    fetchImpl
  );

  if (!res.ok || !res.data || !Array.isArray(res.data.items)) {
    return items;
  }

  const enriched = [...items];
  for (const entry of res.data.items as Array<Record<string, unknown>>) {
    const idx = Number(entry.index);
    if (Number.isInteger(idx) && enriched[idx]) {
      if (typeof entry.category === 'string' && entry.category) {
        enriched[idx].category = classifyFraudCategoryHeuristic(entry.category);
      }
      if (typeof entry.ai_summary === 'string' && entry.ai_summary.trim()) {
        enriched[idx].ai_summary = entry.ai_summary.trim();
      }
    }
  }
  return enriched;
}

export async function fetchGoogleFraudNews(
  fetchImpl: typeof fetch = fetch
): Promise<{ status: ExternalSourceStatus; items: ExternalFeedItem[] }> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY?.trim();
  const cx = process.env.GOOGLE_SEARCH_CX?.trim();

  if (!apiKey || !cx) {
    return {
      status: {
        configured: false,
        ok: false,
        itemCount: 0,
        error:
          'Google Custom Search API requires GOOGLE_SEARCH_API_KEY and GOOGLE_SEARCH_CX in backend .env.',
      },
      items: [],
    };
  }

  const collected: ExternalFeedItem[] = [];
  const retrievedAt = new Date().toISOString();

  for (const q of FRAUD_SEARCH_QUERIES) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const url = new URL(GOOGLE_CUSTOM_SEARCH_URL);
      url.searchParams.set('key', apiKey);
      url.searchParams.set('cx', cx);
      url.searchParams.set('q', q);
      url.searchParams.set('num', '5');
      url.searchParams.set('sort', 'date');

      const res = await fetchImpl(url.toString(), { signal: controller.signal });
      if (res.status === 429) {
        return {
          status: {
            configured: true,
            ok: false,
            itemCount: collected.length,
            error: 'Google Custom Search API rate limit reached.',
          },
          items: collected,
        };
      }
      if (!res.ok) {
        return {
          status: {
            configured: true,
            ok: false,
            itemCount: collected.length,
            error: `Google Custom Search API returned HTTP ${res.status}.`,
          },
          items: collected,
        };
      }

      const json = (await res.json()) as {
        items?: Array<{
          title?: string;
          snippet?: string;
          link?: string;
          displayLink?: string;
          pagemap?: {
            cse_thumbnail?: Array<{ src?: string }>;
            metatags?: Array<Record<string, string>>;
          };
        }>;
      };

      for (const item of json.items || []) {
        if (!item.title || !item.link) continue;
        const meta = item.pagemap?.metatags?.[0] || {};
        const published =
          meta['article:published_time'] || meta['og:updated_time'] || retrievedAt;
        const thumb = item.pagemap?.cse_thumbnail?.[0]?.src || meta['og:image'] || undefined;
        const displaySource = item.displayLink || new URL(item.link).hostname;
        const isOfficial = /\.(gov\.in|rbi\.org\.in|nic\.in)$/i.test(displaySource);

        collected.push({
          id: `gnews-${Buffer.from(item.link).toString('base64url').slice(0, 16)}`,
          title: item.title,
          description: item.snippet || '',
          category: classifyFraudCategoryHeuristic(`${item.title} ${item.snippet || ''}`),
          source_platform: 'Google / News',
          source_name: displaySource,
          source_type: isOfficial ? 'Official Alert' : 'News Report',
          original_url: item.link,
          thumbnail_url: thumb,
          published_at: published,
          retrieved_at: retrievedAt,
          is_external: true,
        });
      }
    } catch {
      return {
        status: {
          configured: true,
          ok: false,
          itemCount: collected.length,
          error: 'Unable to reach Google Custom Search API.',
        },
        items: collected,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    status: { configured: true, ok: true, itemCount: collected.length },
    items: collected,
  };
}

export async function fetchInstagramFraudPosts(
  fetchImpl: typeof fetch = fetch
): Promise<{ status: ExternalSourceStatus; items: ExternalFeedItem[] }> {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  const igUserId = process.env.INSTAGRAM_IG_USER_ID?.trim();

  if (!token || !igUserId) {
    return {
      status: {
        configured: false,
        ok: false,
        itemCount: 0,
        error:
          'Instagram Graph API integration requires INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_IG_USER_ID permissions.',
      },
      items: [],
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const retrievedAt = new Date().toISOString();

  try {
    const url = new URL(`${INSTAGRAM_GRAPH_URL}/${encodeURIComponent(igUserId)}/media`);
    url.searchParams.set(
      'fields',
      'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,username'
    );
    url.searchParams.set('limit', '10');
    url.searchParams.set('access_token', token);

    const res = await fetchImpl(url.toString(), { signal: controller.signal });
    if (res.status === 401 || res.status === 403) {
      return {
        status: {
          configured: true,
          ok: false,
          itemCount: 0,
          error: 'Instagram Graph API permission denied or token expired.',
        },
        items: [],
      };
    }
    if (!res.ok) {
      return {
        status: {
          configured: true,
          ok: false,
          itemCount: 0,
          error: `Instagram Graph API returned HTTP ${res.status}.`,
        },
        items: [],
      };
    }

    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        caption?: string;
        media_type?: string;
        media_url?: string;
        thumbnail_url?: string;
        permalink?: string;
        timestamp?: string;
        username?: string;
      }>;
    };

    const items: ExternalFeedItem[] = [];
    for (const post of json.data || []) {
      const caption = (post.caption || '').trim();
      if (!post.permalink || !caption) continue;
      if (!/(scam|fraud|upi|loan|phishing|cyber|rbi|alert|otp|awareness)/i.test(caption)) {
        continue;
      }

      const firstLine = caption.split('\n')[0].slice(0, 110);
      items.push({
        id: `ig-${post.id || Date.now()}`,
        title: firstLine || 'Instagram Fraud Awareness Post',
        description: caption.slice(0, 320),
        category: classifyFraudCategoryHeuristic(caption),
        source_platform: 'Instagram',
        source_name: post.username ? `@${post.username}` : 'Instagram Public Account',
        source_type: 'Public Social Post',
        original_url: post.permalink,
        thumbnail_url: post.thumbnail_url || post.media_url,
        published_at: post.timestamp || retrievedAt,
        retrieved_at: retrievedAt,
        is_external: true,
      });
    }

    return {
      status: { configured: true, ok: true, itemCount: items.length },
      items,
    };
  } catch {
    return {
      status: {
        configured: true,
        ok: false,
        itemCount: 0,
        error: 'Unable to reach Instagram Graph API.',
      },
      items: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export class FeedExternalManager {
  private cached: ExternalFeedResponse | null = null;
  private cachedAtMs = 0;
  private inFlight: Promise<ExternalFeedResponse> | null = null;

  constructor(startAutoRefresh = false) {
    if (startAutoRefresh) {
      const timer = setInterval(() => {
        if (process.env.GOOGLE_SEARCH_API_KEY || process.env.INSTAGRAM_ACCESS_TOKEN) {
          void this.getFeed(true);
        }
      }, CACHE_TTL_MS);
      timer.unref?.();
    }
  }

  public async getFeed(
    forceRefresh = false,
    fetchImpl: typeof fetch = fetch
  ): Promise<ExternalFeedResponse> {
    const now = Date.now();
    if (!forceRefresh && this.cached && now - this.cachedAtMs < CACHE_TTL_MS) {
      return { ...this.cached, fromCache: true };
    }

    if (this.inFlight) {
      return this.inFlight;
    }

    this.inFlight = (async () => {
      try {
        const [googleRes, igRes] = await Promise.all([
          fetchGoogleFraudNews(fetchImpl),
          fetchInstagramFraudPosts(fetchImpl),
        ]);

        // Deduplicate by normalized URL / title
        const seen = new Set<string>();
        const merged: ExternalFeedItem[] = [];
        for (const item of [...googleRes.items, ...igRes.items]) {
          const key = normalizeDedupeKey(item.original_url, item.title);
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }

        // Sort newest first by publication date
        merged.sort((a, b) => b.published_at.localeCompare(a.published_at));

        const enriched = await enrichWithGroqSummary(merged, fetchImpl);

        const result: ExternalFeedResponse = {
          items: enriched,
          googleStatus: googleRes.status,
          instagramStatus: igRes.status,
          lastRefreshedAt: new Date().toISOString(),
          fromCache: false,
        };

        this.cached = result;
        this.cachedAtMs = Date.now();
        return result;
      } finally {
        this.inFlight = null;
      }
    })();

    return this.inFlight;
  }
}
