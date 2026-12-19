# Mosamukta AI

**Beyond Fraud Detection: Verify, Prevent, Protect and Recover.**

Mosamukta AI is a multilingual financial fraud protection platform designed to help users detect fake loan offers, suspicious links, scam screenshots, and fraudulent financial requests across **English, Kannada, Hindi, Tamil, and Telugu**.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Node.js, Express 5, TypeScript (compiled with `esbuild` for production)
- **AI Engine:** Groq API (`openai/gpt-oss-120b` for text/link/chat analysis, `qwen/qwen3.8-27b` for vision/screenshot analysis)
- **Storage:** JSON file-based persistence for community Feed (`data/feed-db.json` or `FEED_DB_PATH`)

## Local Development

1. **Install dependencies:**
   ```bash
   npm ci
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your `GROQ_API_KEY`:
   ```env
   GROQ_API_KEY=your_actual_groq_api_key
   GROQ_TEXT_MODEL=openai/gpt-oss-120b
   GROQ_VISION_MODEL=qwen/qwen3.8-27b
   PORT=8787
   NODE_ENV=development
   ```

3. **Run in development mode:**
   - Start backend API server:
     ```bash
     npm run server
     ```
   - Start Vite frontend dev server (in a separate terminal):
     ```bash
     npm run dev
     ```
   - Or run both together:
     ```bash
     npm run dev:full
     ```

## Environment Variables

| Variable | Required | Description | Default |
|---|---|---|---|
| `GROQ_API_KEY` | Yes | Groq API key (backend only, never exposed to frontend) | — |
| `GROQ_TEXT_MODEL` | No | Groq text model ID | `openai/gpt-oss-120b` |
| `GROQ_VISION_MODEL` | No | Groq vision model ID | `qwen/qwen3.8-27b` |
| `PORT` | No | Server port (Render sets this automatically) | `8787` |
| `NODE_ENV` | No | Set to `production` on Render | `development` |
| `FEED_DB_PATH` | No | Custom path for persistent Feed JSON database (e.g. Render Persistent Disk mount) | `./data/feed-db.json` |
| `ALLOWED_ORIGINS` | No | Comma-separated extra CORS origins if needed | — |
| `GOOGLE_SEARCH_API_KEY` | No | Optional Google Custom Search API key for live Feed news | — |
| `GOOGLE_SEARCH_CX` | No | Optional Google Custom Search Engine ID | — |
| `INSTAGRAM_ACCESS_TOKEN` | No | Optional Instagram Graph API token for Feed | — |
| `VITE_PUBLIC_APP_URL` | No | Public HTTPS URL for sharing in Settings | — |

## Render Deployment (Single Web Service)

Mosamukta AI deploys as a single Render Web Service where Express serves both the `/api/*` backend and the compiled React frontend (`dist/`).

- **Environment:** Node
- **Build Command:**
  ```bash
  npm ci && npm run build
  ```
- **Start Command:**
  ```bash
  npm start
  ```
- **Health Check Path:**
  `/health` (returns HTTP 200 JSON `{ "success": true, "status": "healthy", ... }`; `/api/health` is also available)

### Persistent Feed Storage on Render

Render's default container filesystem is ephemeral across deploys/restarts. To persist community Feed posts and interactions across restarts:
1. Attach a **Render Persistent Disk** to your Web Service (for example mounted at `/var/data`).
2. Set `FEED_DB_PATH=/var/data/feed-db.json` in Render Environment Variables.

## Vercel Deployment (Full-Stack: Frontend + Serverless API)

Mosamukta AI can also be deployed completely on **Vercel** in a single project using `vercel.json` and the serverless entry point `api/index.ts`.

- **Framework Preset:** Vite (or configured automatically via `vercel.json`)
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Serverless Function:** `api/index.ts` (handles `/api/*` and `/health` via `vercel.json` rewrites, `maxDuration: 30`)
- **Required Environment Variables in Vercel Project Settings:**
  - `GROQ_API_KEY` (server-side only; do **not** prefix with `VITE_`)
  - `GROQ_TEXT_MODEL=openai/gpt-oss-120b`
  - `GROQ_VISION_MODEL=qwen/qwen3.8-27b`
- **Serverless Notes:**
  - Vercel Serverless Functions have a **4.5 MB** request body limit; keep uploaded screenshots under ~3 MB.
  - On Vercel, Feed writes default to `/tmp/mosamukta-feed-db.json` (ephemeral across cold starts) unless an external database is configured.

## Troubleshooting

- **`Cannot GET /` in production:** Ensure `npm run build` ran completely so `dist/index.html` and `dist-server/index.mjs` exist before `npm start`.
- **Groq AI Unavailable:** Verify `GROQ_API_KEY` is set in Render's Environment tab (without quotes) and run the connection test in **Settings**.
- **Unknown `/api/*` routes:** All `/api/*` routes are registered before the SPA fallback and return JSON `404` errors if unmatched.
