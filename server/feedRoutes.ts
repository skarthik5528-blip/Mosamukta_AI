import express from 'express';
import { analyzeFeedStoryWithGroq } from './feedAiService.js';
import { FeedExternalManager } from './feedExternalService.js';
import { detectSensitivePii } from './feedPrivacy.js';
import {
  CONTACT_METHODS,
  FeedStore,
  FRAUD_CATEGORIES,
  type ContactMethod,
  type FeedCommentRecord,
  type FeedPostRecord,
  type FraudCategory,
} from './feedStore.js';
import { sanitizeText, validateImageDataUrl } from './groqService.js';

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
  moderation_status: FeedPostRecord['moderation_status'];
  created_at: string;
  updated_at: string;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  saved_by_me: boolean;
  is_owner: boolean;
  comments: PublicFeedComment[];
}

function getRequesterId(req: express.Request): string | null {
  const raw = req.headers['x-user-id'];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9_-]{6,64}$/.test(trimmed) ? trimmed : null;
}

function buildPublicPost(
  post: FeedPostRecord,
  store: FeedStore,
  requesterId: string | null
): PublicFeedPost {
  const db = store.getRawDb();
  const postLikes = db.likes.filter((l) => l.post_id === post.id);
  const postComments = db.comments
    .filter((c) => c.post_id === post.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const saved = requesterId
    ? db.saved_posts.some((s) => s.post_id === post.id && s.user_id === requesterId)
    : false;
  const liked = requesterId
    ? postLikes.some((l) => l.user_id === requesterId)
    : false;

  return {
    id: post.id,
    author_name: post.anonymous ? 'Anonymous Community Member' : post.author_name,
    title: post.title,
    description: post.description,
    category: post.category,
    contact_method: post.contact_method,
    incident_date: post.incident_date,
    city: post.city,
    state: post.state,
    loss_amount: post.loss_amount,
    advice: post.advice,
    anonymous: post.anonymous,
    is_demo: post.is_demo,
    media_urls: post.media_urls,
    ai_summary: post.ai_summary,
    moderation_status: post.moderation_status,
    created_at: post.created_at,
    updated_at: post.updated_at,
    like_count: postLikes.length,
    comment_count: postComments.length,
    liked_by_me: liked,
    saved_by_me: saved,
    is_owner: Boolean(requesterId && post.user_id === requesterId),
    comments: postComments.map((c) => ({
      id: c.id,
      post_id: c.post_id,
      author_name: c.author_name,
      content: c.content,
      parent_comment_id: c.parent_comment_id,
      is_owner: Boolean(requesterId && c.user_id === requesterId),
      created_at: c.created_at,
    })),
  };
}

export function createFeedRouter(
  store = new FeedStore(),
  externalManager = new FeedExternalManager(true)
) {
  const router = express.Router();
  const commentRateMap = new Map<string, number[]>();

  // GET /api/feed/external (Google News + Instagram Graph API, cached & auto-refreshed)
  router.get('/external', async (req, res) => {
    const source = typeof req.query.source === 'string' ? req.query.source.trim() : 'All';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const forceRefresh = req.query.refresh === 'true';

    const data = await externalManager.getFeed(forceRefresh);
    let items = data.items;

    if (source === 'Google / News' || source === 'Instagram') {
      items = items.filter((it) => it.source_platform === source);
    }
    if (category && category !== 'All Posts') {
      items = items.filter((it) => it.category === category);
    }
    if (search) {
      items = items.filter((it) =>
        `${it.title} ${it.description} ${it.source_name} ${it.category}`
          .toLowerCase()
          .includes(search)
      );
    }

    res.json({
      ok: true,
      items,
      googleStatus: data.googleStatus,
      instagramStatus: data.instagramStatus,
      lastRefreshedAt: data.lastRefreshedAt,
      fromCache: data.fromCache,
    });
  });

  // POST /api/feed/refresh (Manual refresh trigger)
  router.post('/refresh', async (_req, res) => {
    const data = await externalManager.getFeed(true);
    res.json({
      ok: true,
      items: data.items,
      googleStatus: data.googleStatus,
      instagramStatus: data.instagramStatus,
      lastRefreshedAt: data.lastRefreshedAt,
      fromCache: false,
    });
  });

  // GET /api/feed/posts (search, filter, sort, savedOnly, pagination)
  router.get('/posts', (req, res) => {
    const requesterId = getRequesterId(req);
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'latest';
    const savedOnly = req.query.savedOnly === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 6));

    const db = store.getRawDb();
    let items = db.posts
      .filter((p) => p.moderation_status !== 'Removed')
      .map((p) => buildPublicPost(p, store, requesterId));

    if (category && category !== 'All Posts') {
      items = items.filter((p) => p.category === category);
    }

    if (savedOnly) {
      items = items.filter((p) => p.saved_by_me);
    }

    if (search) {
      items = items.filter((p) => {
        const hay = `${p.title} ${p.description} ${p.category} ${p.contact_method} ${p.city} ${p.state} ${p.advice || ''}`.toLowerCase();
        return hay.includes(search);
      });
    }

    if (sort === 'most_liked') {
      items.sort((a, b) => b.like_count - a.like_count || b.created_at.localeCompare(a.created_at));
    } else if (sort === 'most_discussed') {
      items.sort((a, b) => b.comment_count - a.comment_count || b.created_at.localeCompare(a.created_at));
    } else {
      items.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }

    const total = items.length;
    const startIdx = (page - 1) * limit;
    const paged = items.slice(startIdx, startIdx + limit);

    res.json({
      ok: true,
      posts: paged,
      pagination: {
        page,
        limit,
        total,
        hasMore: startIdx + limit < total,
      },
    });
  });

  // GET /api/feed/posts/:id
  router.get('/posts/:id', (req, res) => {
    const requesterId = getRequesterId(req);
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id && p.moderation_status !== 'Removed');
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    res.json({ ok: true, post: buildPublicPost(post, store, requesterId) });
  });

  // POST /api/feed/posts
  router.post('/posts', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication session required to publish.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const title = sanitizeText(body.title, 150);
    const description = sanitizeText(body.description, 3000);
    const advice = sanitizeText(body.advice, 600);
    const city = sanitizeText(body.city, 80);
    const state = sanitizeText(body.state, 80);
    const incidentDate = sanitizeText(body.incident_date, 30);
    const authorName = sanitizeText(body.author_name, 60) || 'Community Member';
    const anonymous = body.anonymous === true;
    const aiSummary = sanitizeText(body.ai_summary, 800) || undefined;

    const category = FRAUD_CATEGORIES.includes(body.category as FraudCategory)
      ? (body.category as FraudCategory)
      : null;
    const contactMethod = CONTACT_METHODS.includes(body.contact_method as ContactMethod)
      ? (body.contact_method as ContactMethod)
      : 'Other';

    if (title.length < 4 || description.length < 15 || !category) {
      res.status(400).json({
        ok: false,
        error: 'Please provide a title (4+ chars), description (15+ chars), and valid fraud category.',
      });
      return;
    }

    // Sensitive PII / credential protection
    const piiCheck = detectSensitivePii(`${title}\n${description}\n${advice}`);
    if (piiCheck.hasSensitiveData) {
      res.status(422).json({
        ok: false,
        code: 'SENSITIVE_DATA_DETECTED',
        error: `Please remove sensitive personal or financial details before publishing: ${piiCheck.reasons.join(' ')}`,
      });
      return;
    }

    // Validate optional images (max 2)
    const mediaUrls: string[] = [];
    if (Array.isArray(body.media_urls)) {
      for (const rawUrl of body.media_urls.slice(0, 2)) {
        const imgCheck = validateImageDataUrl(rawUrl);
        if (!imgCheck.ok) {
          res.status(400).json({ ok: false, error: imgCheck.error });
          return;
        }
        mediaUrls.push(imgCheck.dataUrl);
      }
    }

    const lossNum = Number(body.loss_amount);
    const lossAmount = Number.isFinite(lossNum) && lossNum > 0 ? Math.round(lossNum) : undefined;
    const nowIso = new Date().toISOString();

    const newPost: FeedPostRecord = {
      id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      user_id: userId,
      author_name: authorName,
      title,
      description,
      category,
      contact_method: contactMethod,
      incident_date: incidentDate,
      city,
      state,
      loss_amount: lossAmount,
      advice: advice || undefined,
      anonymous,
      is_demo: false,
      media_urls: mediaUrls,
      ai_summary: aiSummary,
      moderation_status: 'Published',
      created_at: nowIso,
      updated_at: nowIso,
    };

    store.getRawDb().posts.unshift(newPost);
    store.save();
    res.status(201).json({ ok: true, post: buildPublicPost(newPost, store, userId) });
  });

  // PUT /api/feed/posts/:id (Update own post)
  router.put('/posts/:id', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    if (post.user_id !== userId) {
      res.status(403).json({ ok: false, error: 'You can only edit your own posts.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const title = sanitizeText(body.title, 150) || post.title;
    const description = sanitizeText(body.description, 3000) || post.description;
    const piiCheck = detectSensitivePii(`${title}\n${description}`);
    if (piiCheck.hasSensitiveData) {
      res.status(422).json({
        ok: false,
        code: 'SENSITIVE_DATA_DETECTED',
        error: piiCheck.reasons.join(' '),
      });
      return;
    }

    post.title = title;
    post.description = description;
    if (typeof body.advice === 'string') post.advice = sanitizeText(body.advice, 600);
    post.updated_at = new Date().toISOString();
    store.save();
    res.json({ ok: true, post: buildPublicPost(post, store, userId) });
  });

  // DELETE /api/feed/posts/:id (Delete own post)
  router.delete('/posts/:id', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = store.getRawDb();
    const idx = db.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    if (db.posts[idx].user_id !== userId) {
      res.status(403).json({ ok: false, error: 'You can only delete your own posts.' });
      return;
    }
    const postId = db.posts[idx].id;
    db.posts.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.post_id !== postId);
    db.likes = db.likes.filter((l) => l.post_id !== postId);
    db.saved_posts = db.saved_posts.filter((s) => s.post_id !== postId);
    store.save();
    res.json({ ok: true });
  });

  // POST /api/feed/posts/:id/like
  router.post('/posts/:id/like', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required to like posts.' });
      return;
    }
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id && p.moderation_status !== 'Removed');
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    const exists = db.likes.some((l) => l.post_id === post.id && l.user_id === userId);
    if (!exists) {
      db.likes.push({
        id: `like-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        post_id: post.id,
        user_id: userId,
        created_at: new Date().toISOString(),
      });
      store.save();
    }
    res.json({ ok: true, post: buildPublicPost(post, store, userId) });
  });

  // DELETE /api/feed/posts/:id/like
  router.delete('/posts/:id/like', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    db.likes = db.likes.filter((l) => !(l.post_id === post.id && l.user_id === userId));
    store.save();
    res.json({ ok: true, post: buildPublicPost(post, store, userId) });
  });

  // POST /api/feed/posts/:id/save
  router.post('/posts/:id/save', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required to save posts.' });
      return;
    }
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id && p.moderation_status !== 'Removed');
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    const exists = db.saved_posts.some((s) => s.post_id === post.id && s.user_id === userId);
    if (!exists) {
      db.saved_posts.push({
        id: `save-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        post_id: post.id,
        user_id: userId,
        created_at: new Date().toISOString(),
      });
      store.save();
    }
    res.json({ ok: true, post: buildPublicPost(post, store, userId) });
  });

  // DELETE /api/feed/posts/:id/save
  router.delete('/posts/:id/save', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }
    db.saved_posts = db.saved_posts.filter((s) => !(s.post_id === post.id && s.user_id === userId));
    store.save();
    res.json({ ok: true, post: buildPublicPost(post, store, userId) });
  });

  // POST /api/feed/posts/:id/comments
  router.post('/posts/:id/comments', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required to comment.' });
      return;
    }

    // Simple spam/rate-limit protection (max 10 comments per 60s per user)
    const nowMs = Date.now();
    const recent = (commentRateMap.get(userId) || []).filter((ts) => nowMs - ts < 60000);
    if (recent.length >= 10) {
      res.status(429).json({ ok: false, error: 'Too many comments in a short time. Please wait a moment.' });
      return;
    }

    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id && p.moderation_status !== 'Removed');
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const content = sanitizeText(body.content, 600);
    const authorName = sanitizeText(body.author_name, 50) || 'Community Member';
    const parentCommentId = sanitizeText(body.parent_comment_id, 64) || undefined;

    if (content.length < 2) {
      res.status(400).json({ ok: false, error: 'Comment cannot be empty.' });
      return;
    }

    const piiCheck = detectSensitivePii(content);
    if (piiCheck.hasSensitiveData) {
      res.status(422).json({
        ok: false,
        code: 'SENSITIVE_DATA_DETECTED',
        error: `Comment blocked: ${piiCheck.reasons.join(' ')}`,
      });
      return;
    }

    const comment: FeedCommentRecord = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      post_id: post.id,
      user_id: userId,
      author_name: authorName,
      content,
      parent_comment_id: parentCommentId,
      created_at: new Date().toISOString(),
    };

    db.comments.push(comment);
    recent.push(nowMs);
    commentRateMap.set(userId, recent);
    store.save();

    res.status(201).json({ ok: true, post: buildPublicPost(post, store, userId) });
  });

  // DELETE /api/feed/comments/:commentId
  router.delete('/comments/:commentId', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = store.getRawDb();
    const idx = db.comments.findIndex((c) => c.id === req.params.commentId);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Comment not found.' });
      return;
    }
    if (db.comments[idx].user_id !== userId) {
      res.status(403).json({ ok: false, error: 'You can only delete your own comments.' });
      return;
    }
    const postId = db.comments[idx].post_id;
    db.comments.splice(idx, 1);
    store.save();
    const post = db.posts.find((p) => p.id === postId);
    res.json({ ok: true, post: post ? buildPublicPost(post, store, userId) : null });
  });

  // POST /api/feed/posts/:id/report
  router.post('/posts/:id/report', (req, res) => {
    const userId = getRequesterId(req);
    if (!userId) {
      res.status(401).json({ ok: false, error: 'Authentication required to report posts.' });
      return;
    }
    const db = store.getRawDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ ok: false, error: 'Post not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const reason = sanitizeText(body.reason, 100);
    const description = sanitizeText(body.description, 500);
    if (!reason) {
      res.status(400).json({ ok: false, error: 'Please select a report reason.' });
      return;
    }

    db.reports.push({
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      post_id: post.id,
      reporter_id: userId,
      reason,
      description,
      status: 'Pending Review',
      created_at: new Date().toISOString(),
    });

    const uniqueReporters = new Set(
      db.reports.filter((r) => r.post_id === post.id).map((r) => r.reporter_id)
    );
    if (uniqueReporters.size >= 3) {
      post.moderation_status = 'Under Review';
    }

    store.save();
    res.status(201).json({
      ok: true,
      moderation_status: post.moderation_status,
      message: 'Report submitted for moderation review.',
    });
  });

  // POST /api/feed/ai-analyze
  router.post('/ai-analyze', async (req, res) => {
    const body = req.body as { title?: unknown; description?: unknown; contact_method?: unknown };
    const result = await analyzeFeedStoryWithGroq({
      title: body?.title,
      description: body?.description,
      contactMethod: body?.contact_method,
    });
    if (!result.ok || !result.data) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        error: result.errorMessage,
      });
      return;
    }
    res.json({ ok: true, data: result.data });
  });

  return router;
}
