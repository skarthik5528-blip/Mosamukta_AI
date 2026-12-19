import { getApiBaseUrl } from './groqClient';

export type FraudCategory =
  | 'UPI Scams'
  | 'Loan Scams'
  | 'Job Scams'
  | 'Investment Scams'
  | 'Phishing'
  | 'Banking Fraud'
  | 'Social Media Scams'
  | 'Digital Arrest Scams'
  | 'Other Cyber Frauds';

export type ContactMethod =
  | 'WhatsApp'
  | 'Phone Call'
  | 'SMS'
  | 'Instagram'
  | 'Facebook'
  | 'Telegram'
  | 'Website'
  | 'Email'
  | 'Other';

export interface PublicFeedComment {
  id: string;
  post_id: string;
  author_name: string;
  content: string;
  parent_comment_id?: string;
  is_owner: boolean;
  created_at: string;
}

export interface PublicFeedPost {
  id: string;
  author_name: string;
  title: string;
  description: string;
  category: FraudCategory;
  contact_method: ContactMethod;
  incident_date: string;
  city: string;
  state: string;
  loss_amount?: number;
  advice?: string;
  anonymous: boolean;
  is_demo: boolean;
  media_urls: string[];
  ai_summary?: string;
  moderation_status: 'Pending Review' | 'Published' | 'Under Review' | 'Removed';
  created_at: string;
  updated_at: string;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  is_owner: boolean;
  comments: PublicFeedComment[];
}

export interface FeedAiAnalysis {
  suggested_category: string;
  warning_signs: string[];
  safety_advice: string[];
  evidence_to_preserve: string[];
  ai_summary: string;
  disclaimer: string;
}

export interface ExternalFeedItem {
  id: string;
  title: string;
  description: string;
  category: FraudCategory;
  source_platform: 'Google / News' | 'Instagram';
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

export interface ExternalFeedResult {
  ok: boolean;
  items: ExternalFeedItem[];
  googleStatus?: ExternalSourceStatus;
  instagramStatus?: ExternalSourceStatus;
  lastRefreshedAt?: string | null;
  error?: string;
}

export const FEED_CATEGORIES: Array<'All Posts' | FraudCategory> = [
  'All Posts',
  'UPI Scams',
  'Loan Scams',
  'Job Scams',
  'Investment Scams',
  'Phishing',
  'Banking Fraud',
  'Social Media Scams',
  'Digital Arrest Scams',
  'Other Cyber Frauds',
];

export const FEED_CONTACT_METHODS: ContactMethod[] = [
  'WhatsApp',
  'Phone Call',
  'SMS',
  'Instagram',
  'Facebook',
  'Telegram',
  'Website',
  'Email',
  'Other',
];

const USER_STORAGE_KEY = 'mosamukta_feed_user_v1';

export interface FeedUserProfile {
  userId: string;
  displayName: string;
}

export function getOrCreateFeedUser(): FeedUserProfile {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FeedUserProfile>;
      if (parsed.userId && parsed.displayName) {
        return { userId: parsed.userId, displayName: parsed.displayName };
      }
    }
  } catch {
    // Ignore storage error
  }

  const created: FeedUserProfile = {
    userId: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    displayName: 'Community Member',
  };
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(created));
  } catch {
    // Ignore
  }
  return created;
}

export function updateFeedDisplayName(displayName: string): FeedUserProfile {
  const current = getOrCreateFeedUser();
  const updated: FeedUserProfile = {
    ...current,
    displayName: displayName.trim().slice(0, 50) || 'Community Member',
  };
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

function authHeaders(): Record<string, string> {
  const user = getOrCreateFeedUser();
  return {
    'Content-Type': 'application/json',
    'x-user-id': user.userId,
  };
}

export async function fetchFeedPosts(params: {
  category?: string;
  search?: string;
  sort?: 'latest' | 'most_liked' | 'most_discussed';
  savedOnly?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  ok: boolean;
  posts: PublicFeedPost[];
  hasMore: boolean;
  total: number;
  error?: string;
}> {
  try {
    const qs = new URLSearchParams();
    if (params.category && params.category !== 'All Posts') qs.set('category', params.category);
    if (params.search) qs.set('search', params.search);
    if (params.sort) qs.set('sort', params.sort);
    if (params.savedOnly) qs.set('savedOnly', 'true');
    qs.set('page', String(params.page ?? 1));
    qs.set('limit', String(params.limit ?? 6));

    const res = await fetch(`${getApiBaseUrl()}/api/feed/posts?${qs.toString()}`, {
      headers: { 'x-user-id': getOrCreateFeedUser().userId },
    });
    const json = (await res.json()) as {
      ok?: boolean;
      posts?: PublicFeedPost[];
      pagination?: { hasMore?: boolean; total?: number };
      error?: string;
    };
    if (!res.ok || !json.ok) {
      return { ok: false, posts: [], hasMore: false, total: 0, error: json.error || 'Failed to load feed.' };
    }
    return {
      ok: true,
      posts: json.posts || [],
      hasMore: Boolean(json.pagination?.hasMore),
      total: json.pagination?.total ?? 0,
    };
  } catch {
    return { ok: false, posts: [], hasMore: false, total: 0, error: 'Unable to reach Feed backend server.' };
  }
}

export async function fetchSingleFeedPost(postId: string): Promise<{
  ok: boolean;
  post?: PublicFeedPost;
  error?: string;
}> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/feed/posts/${encodeURIComponent(postId)}`, {
      headers: { 'x-user-id': getOrCreateFeedUser().userId },
    });
    const json = (await res.json()) as { ok?: boolean; post?: PublicFeedPost; error?: string };
    if (!res.ok || !json.ok || !json.post) {
      return { ok: false, error: json.error || 'Post not found.' };
    }
    return { ok: true, post: json.post };
  } catch {
    return { ok: false, error: 'Unable to load post.' };
  }
}

export async function createFeedPost(payload: {
  title: string;
  description: string;
  category: FraudCategory;
  contact_method: ContactMethod;
  incident_date: string;
  city: string;
  state: string;
  loss_amount?: number;
  advice?: string;
  anonymous: boolean;
  media_urls: string[];
  ai_summary?: string;
}): Promise<{ ok: boolean; post?: PublicFeedPost; error?: string }> {
  try {
    const user = getOrCreateFeedUser();
    const res = await fetch(`${getApiBaseUrl()}/api/feed/posts`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ...payload, author_name: user.displayName }),
    });
    const json = (await res.json()) as { ok?: boolean; post?: PublicFeedPost; error?: string };
    if (!res.ok || !json.ok || !json.post) {
      return { ok: false, error: json.error || 'Failed to publish post.' };
    }
    return { ok: true, post: json.post };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function deleteFeedPost(postId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/feed/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const json = (await res.json()) as { ok?: boolean; error?: string };
    return res.ok && json.ok ? { ok: true } : { ok: false, error: json.error || 'Delete failed.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function toggleLikePost(
  postId: string,
  currentlyLiked: boolean
): Promise<{ ok: boolean; post?: PublicFeedPost; error?: string }> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/feed/posts/${encodeURIComponent(postId)}/like`, {
      method: currentlyLiked ? 'DELETE' : 'POST',
      headers: authHeaders(),
    });
    const json = (await res.json()) as { ok?: boolean; post?: PublicFeedPost; error?: string };
    return res.ok && json.ok && json.post
      ? { ok: true, post: json.post }
      : { ok: false, error: json.error || 'Failed to update like.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function toggleSavePost(
  postId: string,
  currentlySaved: boolean
): Promise<{ ok: boolean; post?: PublicFeedPost; error?: string }> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/feed/posts/${encodeURIComponent(postId)}/save`, {
      method: currentlySaved ? 'DELETE' : 'POST',
      headers: authHeaders(),
    });
    const json = (await res.json()) as { ok?: boolean; post?: PublicFeedPost; error?: string };
    return res.ok && json.ok && json.post
      ? { ok: true, post: json.post }
      : { ok: false, error: json.error || 'Failed to save post.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function addFeedComment(
  postId: string,
  content: string,
  parentCommentId?: string
): Promise<{ ok: boolean; post?: PublicFeedPost; error?: string }> {
  try {
    const user = getOrCreateFeedUser();
    const res = await fetch(
      `${getApiBaseUrl()}/api/feed/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          content,
          author_name: user.displayName,
          parent_comment_id: parentCommentId,
        }),
      }
    );
    const json = (await res.json()) as { ok?: boolean; post?: PublicFeedPost; error?: string };
    return res.ok && json.ok && json.post
      ? { ok: true, post: json.post }
      : { ok: false, error: json.error || 'Failed to post comment.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function deleteFeedComment(
  commentId: string
): Promise<{ ok: boolean; post?: PublicFeedPost | null; error?: string }> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/api/feed/comments/${encodeURIComponent(commentId)}`,
      {
        method: 'DELETE',
        headers: authHeaders(),
      }
    );
    const json = (await res.json()) as { ok?: boolean; post?: PublicFeedPost | null; error?: string };
    return res.ok && json.ok
      ? { ok: true, post: json.post }
      : { ok: false, error: json.error || 'Failed to delete comment.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function reportFeedPost(
  postId: string,
  reason: string,
  description: string
): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/api/feed/posts/${encodeURIComponent(postId)}/report`,
      {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ reason, description }),
      }
    );
    const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
    return res.ok && json.ok
      ? { ok: true, message: json.message }
      : { ok: false, error: json.error || 'Failed to submit report.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function analyzeStoryWithAi(payload: {
  title: string;
  description: string;
  contact_method: string;
}): Promise<{ ok: boolean; data?: FeedAiAnalysis; error?: string }> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/feed/ai-analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { ok?: boolean; data?: FeedAiAnalysis; error?: string };
    return res.ok && json.ok && json.data
      ? { ok: true, data: json.data }
      : { ok: false, error: json.error || 'AI story analysis unavailable.' };
  } catch {
    return { ok: false, error: 'Backend server unreachable.' };
  }
}

export async function fetchExternalFeed(params: {
  source?: string;
  category?: string;
  search?: string;
}): Promise<ExternalFeedResult> {
  try {
    const qs = new URLSearchParams();
    if (params.source && params.source !== 'All') qs.set('source', params.source);
    if (params.category && params.category !== 'All Posts') qs.set('category', params.category);
    if (params.search) qs.set('search', params.search);

    const res = await fetch(`${getApiBaseUrl()}/api/feed/external?${qs.toString()}`);
    const json = (await res.json()) as ExternalFeedResult;
    if (!res.ok || !json.ok) {
      return { ok: false, items: [], error: json.error || 'Failed to load live fraud feed.' };
    }
    return json;
  } catch {
    return { ok: false, items: [], error: 'Unable to reach Feed backend server.' };
  }
}

export async function refreshExternalFeed(): Promise<ExternalFeedResult> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/feed/refresh`, { method: 'POST' });
    const json = (await res.json()) as ExternalFeedResult;
    if (!res.ok || !json.ok) {
      return { ok: false, items: [], error: json.error || 'Refresh failed.' };
    }
    return json;
  } catch {
    return { ok: false, items: [], error: 'Unable to reach Feed backend server.' };
  }
}
