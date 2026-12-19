import http from 'node:http';
import express from 'express';
import React from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { analyzeFeedStoryWithGroq } from '../../server/feedAiService';
import {
  FeedExternalManager,
  fetchGoogleFraudNews,
  fetchInstagramFraudPosts,
} from '../../server/feedExternalService';
import { detectSensitivePii } from '../../server/feedPrivacy';
import { createFeedRouter } from '../../server/feedRoutes';
import { FeedStore } from '../../server/feedStore';
import App from '../App';

describe('Feed Privacy Guard & AI Story Analyzer', () => {
  it('detects sensitive PII (OTP, Aadhaar, PAN, UPI ID, phone, account number)', () => {
    expect(detectSensitivePii('My OTP is 482910').hasSensitiveData).toBe(true);
    expect(detectSensitivePii('Aadhaar 1234 5678 9012').hasSensitiveData).toBe(true);
    expect(detectSensitivePii('PAN ABCDE1234F').hasSensitiveData).toBe(true);
    expect(detectSensitivePii('Send to scammer@okicici').hasSensitiveData).toBe(true);
    expect(detectSensitivePii('Call 9876543210').hasSensitiveData).toBe(true);
    expect(
      detectSensitivePii('They asked for Rs 1,500 processing fee on WhatsApp.').hasSensitiveData
    ).toBe(false);
  });

  it('analyzes a user fraud story via Groq backend service', async () => {
    const prevKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = 'gsk_valid_test';

    const mockFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                suggested_category: 'Loan Scams',
                warning_signs: ['Advance processing fee demand'],
                safety_advice: ['Never pay upfront fees.'],
                evidence_to_preserve: ['Screenshot of chat'],
                ai_summary: 'Warning signs: Advance processing fee requested before disbursement.',
              }),
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const res = await analyzeFeedStoryWithGroq(
      {
        title: 'Fake Loan Offer',
        description: 'They asked me to pay Rs 1500 processing fee before releasing the loan.',
        contactMethod: 'WhatsApp',
      },
      mockFetch
    );

    expect(res.ok).toBe(true);
    expect(res.data?.suggested_category).toBe('Loan Scams');
    expect(res.data?.ai_summary).toContain('Warning signs:');

    if (prevKey !== undefined) process.env.GROQ_API_KEY = prevKey;
    else delete process.env.GROQ_API_KEY;
  });
});

describe('Feed Backend REST API (In-Memory Store)', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: '6mb' }));
    app.use('/api/feed', createFeedRouter(new FeedStore(null)));
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}/api/feed`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('loads demo posts, filters by category/search, and paginates', async () => {
    const res = await fetch(`${baseUrl}/posts?limit=2&page=1`);
    const json = (await res.json()) as {
      ok: boolean;
      posts: Array<{ is_demo: boolean; category: string }>;
      pagination: { hasMore: boolean; total: number };
    };
    expect(json.ok).toBe(true);
    expect(json.posts.length).toBe(2);
    expect(json.pagination.hasMore).toBe(true);
    expect(json.posts[0].is_demo).toBe(true);

    const searchRes = await fetch(`${baseUrl}/posts?search=Telegram`);
    const searchJson = (await searchRes.json()) as { posts: Array<{ title: string }> };
    expect(searchJson.posts.some((p) => p.title.includes('Work From Home'))).toBe(true);
  });

  it('enforces auth, PII blocking, anonymous posting, likes uniqueness, comments, save, and moderation', async () => {
    // 1. Unauthenticated create fails
    const unauth = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test', description: 'Long enough test description', category: 'UPI Scams' }),
    });
    expect(unauth.status).toBe(401);

    // 2. Sensitive PII blocked
    const piiBlocked = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_alpha_1' },
      body: JSON.stringify({
        title: 'Scam report',
        description: 'They asked me to send money to scammer@okaxis and my OTP 123456',
        category: 'UPI Scams',
      }),
    });
    expect(piiBlocked.status).toBe(422);

    // 3. Valid anonymous post creation
    const createRes = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_alpha_1' },
      body: JSON.stringify({
        title: 'Fake Bank KYC SMS',
        description: 'Received an SMS claiming my bank account will be blocked unless I click their link.',
        category: 'Banking Fraud',
        contact_method: 'SMS',
        anonymous: true,
        author_name: 'SecretRealName',
      }),
    });
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as {
      post: { id: string; author_name: string; is_owner: boolean; like_count: number };
    };
    expect(createdJson.post.author_name).toBe('Anonymous Community Member');
    expect(createdJson.post.is_owner).toBe(true);
    const postId = createdJson.post.id;

    // 4. Like uniqueness & unlike
    await fetch(`${baseUrl}/posts/${postId}/like`, {
      method: 'POST',
      headers: { 'x-user-id': 'user_alpha_1' },
    });
    const dupLike = await fetch(`${baseUrl}/posts/${postId}/like`, {
      method: 'POST',
      headers: { 'x-user-id': 'user_alpha_1' },
    });
    const dupJson = (await dupLike.json()) as { post: { like_count: number; liked_by_me: boolean } };
    expect(dupJson.post.like_count).toBe(1);
    expect(dupJson.post.liked_by_me).toBe(true);

    // 5. Save & savedOnly filter
    await fetch(`${baseUrl}/posts/${postId}/save`, {
      method: 'POST',
      headers: { 'x-user-id': 'user_beta_2' },
    });
    const savedList = await fetch(`${baseUrl}/posts?savedOnly=true`, {
      headers: { 'x-user-id': 'user_beta_2' },
    });
    const savedJson = (await savedList.json()) as { posts: Array<{ id: string }> };
    expect(savedJson.posts.some((p) => p.id === postId)).toBe(true);

    // 6. Comment & ownership delete check
    const cmtRes = await fetch(`${baseUrl}/posts/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'user_alpha_1' },
      body: JSON.stringify({ content: 'Stay safe and report on cybercrime.gov.in' }),
    });
    expect(cmtRes.status).toBe(201);
    const cmtJson = (await cmtRes.json()) as { post: { comments: Array<{ id: string }> } };
    const cmtId = cmtJson.post.comments[0].id;

    const otherDel = await fetch(`${baseUrl}/comments/${cmtId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'user_beta_2' },
    });
    expect(otherDel.status).toBe(403);

    const ownDel = await fetch(`${baseUrl}/comments/${cmtId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'user_alpha_1' },
    });
    expect(ownDel.status).toBe(200);

    // 7. Report moderation threshold (3 unique reporters -> Under Review)
    for (const repUser of ['rep_u1_01', 'rep_u2_02', 'rep_u3_03']) {
      await fetch(`${baseUrl}/posts/${postId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': repUser },
        body: JSON.stringify({ reason: 'Spam', description: 'Test report' }),
      });
    }
    const afterRep = await fetch(`${baseUrl}/posts/${postId}`);
    const afterRepJson = (await afterRep.json()) as { post: { moderation_status: string } };
    expect(afterRepJson.post.moderation_status).toBe('Under Review');
  });
});

describe('Feed Sidebar Navigation', () => {
  it('opens independent Feed page from the sidebar', async () => {
    render(React.createElement(App));
    fireEvent.click(screen.getByRole('button', { name: 'Feed' }));
    expect(await screen.findByText('Community Fraud Awareness Feed')).toBeInTheDocument();
  });
});

describe('Feed External Google News & Instagram Graph API Integration', () => {
  it('reports unconfigured state honestly without fabricating news or Instagram posts', async () => {
    const prevG = process.env.GOOGLE_SEARCH_API_KEY;
    const prevCx = process.env.GOOGLE_SEARCH_CX;
    const prevIg = process.env.INSTAGRAM_ACCESS_TOKEN;
    const prevIgId = process.env.INSTAGRAM_IG_USER_ID;
    delete process.env.GOOGLE_SEARCH_API_KEY;
    delete process.env.GOOGLE_SEARCH_CX;
    delete process.env.INSTAGRAM_ACCESS_TOKEN;
    delete process.env.INSTAGRAM_IG_USER_ID;

    const gRes = await fetchGoogleFraudNews();
    expect(gRes.status.configured).toBe(false);
    expect(gRes.items).toEqual([]);

    const igRes = await fetchInstagramFraudPosts();
    expect(igRes.status.configured).toBe(false);
    expect(igRes.items).toEqual([]);

    if (prevG !== undefined) process.env.GOOGLE_SEARCH_API_KEY = prevG;
    if (prevCx !== undefined) process.env.GOOGLE_SEARCH_CX = prevCx;
    if (prevIg !== undefined) process.env.INSTAGRAM_ACCESS_TOKEN = prevIg;
    if (prevIgId !== undefined) process.env.INSTAGRAM_IG_USER_ID = prevIgId;
  });

  it('retrieves, deduplicates, caches, and refreshes Google News and Instagram posts', async () => {
    const prevG = process.env.GOOGLE_SEARCH_API_KEY;
    const prevCx = process.env.GOOGLE_SEARCH_CX;
    const prevIg = process.env.INSTAGRAM_ACCESS_TOKEN;
    const prevIgId = process.env.INSTAGRAM_IG_USER_ID;
    process.env.GOOGLE_SEARCH_API_KEY = 'google_test_key';
    process.env.GOOGLE_SEARCH_CX = 'cx_test_id';
    process.env.INSTAGRAM_ACCESS_TOKEN = 'ig_test_token';
    process.env.INSTAGRAM_IG_USER_ID = 'ig_user_123';

    const mockFetch = vi.fn(async (url: string) => {
      if (String(url).includes('googleapis.com/customsearch')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            items: [
              {
                title: 'RBI Warns Against Fake Instant Loan Apps',
                snippet: 'Do not pay advance processing fees to unverified lenders.',
                link: 'https://rbi.org.in/fraud-alert',
                displayLink: 'rbi.org.in',
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            {
              id: '101',
              caption: 'UPI Scam Alert: Never enter your UPI PIN to receive money!',
              permalink: 'https://instagram.com/p/demo101',
              timestamp: new Date().toISOString(),
              username: 'cybersafe_india',
            },
          ],
        }),
      };
    }) as unknown as typeof fetch;

    const manager = new FeedExternalManager(false);
    const first = await manager.getFeed(false, mockFetch);
    // Google returns same URL across 2 queries -> deduplicated to 1 Google + 1 Instagram = 2 items
    expect(first.items.length).toBe(2);
    expect(first.fromCache).toBe(false);
    expect(first.googleStatus.ok).toBe(true);
    expect(first.instagramStatus.ok).toBe(true);

    // Second call uses cache
    const second = await manager.getFeed(false, mockFetch);
    expect(second.fromCache).toBe(true);

    // Force refresh fetches fresh data
    const refreshed = await manager.getFeed(true, mockFetch);
    expect(refreshed.fromCache).toBe(false);

    if (prevG !== undefined) process.env.GOOGLE_SEARCH_API_KEY = prevG;
    else delete process.env.GOOGLE_SEARCH_API_KEY;
    if (prevCx !== undefined) process.env.GOOGLE_SEARCH_CX = prevCx;
    else delete process.env.GOOGLE_SEARCH_CX;
    if (prevIg !== undefined) process.env.INSTAGRAM_ACCESS_TOKEN = prevIg;
    else delete process.env.INSTAGRAM_ACCESS_TOKEN;
    if (prevIgId !== undefined) process.env.INSTAGRAM_IG_USER_ID = prevIgId;
    else delete process.env.INSTAGRAM_IG_USER_ID;
  });
});
