# Mosamukta AI

**Beyond Fraud Detection: Verify, Prevent, Protect and Recover.**

Mosamukta AI is a multilingual financial fraud protection platform designed to help users detect fake loan offers, suspicious links, scam screenshots, and fraudulent financial requests across **English, Kannada, Hindi, Tamil, and Telugu**.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Node.js, Express 5, TypeScript (Vercel Serverless Functions in `api/`)
- **AI Engine:** Groq API (`openai/gpt-oss-120b` for text/link/chat analysis, `qwen/qwen3.8-27b` for vision/screenshot analysis)
- **Multilingual Voice:** Browser Speech Recognition + Cloud TTS (Sarvam AI / Google Cloud TTS) for `en-IN`, `hi-IN`, `te-IN`, `kn-IN`, and `ta-IN`
- **Storage:** JSON file-based persistence for community Feed (`data/feed-db.json` locally, `/tmp/mosamukta-feed-db.json` on Vercel)

## Local Development

1. **Install dependencies:**
   ```bash
   npm ci
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your keys:
   ```env
   GROQ_API_KEY=your_actual_groq_api_key
   GROQ_TEXT_MODEL=openai/gpt-oss-120b
   GROQ_VISION_MODEL=qwen/qwen3.8-27b
   SARVAM_API_KEY=your_actual_sarvam_api_key
   PORT=8787
   NODE_ENV=development
   ```

3. **Run in development mode:**
   - Terminal 1 (Backend API server):
     ```bash
     npm run server
     ```
   - Terminal 2 (Vite frontend dev server):
     ```bash
     npm run dev
     ```

## Environment Variables

| Variable | Required | Description | Default |
|---|---|---|---|
| `GROQ_API_KEY` | Yes | Groq API key (backend only, never exposed to frontend) | — |
| `GROQ_TEXT_MODEL` | No | Groq text model ID | `openai/gpt-oss-120b` |
| `GROQ_VISION_MODEL` | No | Groq vision model ID | `qwen/qwen3.8-27b` |
| `SARVAM_API_KEY` | Recommended | Sarvam AI key for multilingual Cloud TTS (`en-IN`, `hi-IN`, `te-IN`, `kn-IN`, `ta-IN`) | — |
| `SARVAM_TTS_MODEL` | No | Sarvam AI TTS model | `bulbul:v3` |
| `SARVAM_TTS_SPEAKER` | No | Sarvam AI TTS speaker voice | `priya` |
| `GOOGLE_TTS_API_KEY` | Optional | Google Cloud Text-to-Speech API key (alternative Cloud TTS provider) | — |
| `PORT` | No | Local backend server port | `8787` |
| `NODE_ENV` | No | `development` or `production` | `development` |
| `ALLOWED_ORIGINS` | No | Comma-separated extra CORS origins if needed | — |
| `GOOGLE_SEARCH_API_KEY` | No | Optional Google Custom Search API key for live Feed news | — |
| `GOOGLE_SEARCH_CX` | No | Optional Google Custom Search Engine ID | — |
| `INSTAGRAM_ACCESS_TOKEN` | No | Optional Instagram Graph API token for Feed | — |
| `VITE_PUBLIC_APP_URL` | No | Optional public HTTPS URL for sharing in Settings | — |

## Vercel Deployment (Frontend + Serverless Backend)

Mosamukta AI deploys as a single Vercel project using `vercel.json`, `api/index.ts`, and `api/health.ts`.

- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Serverless Functions:** `api/health.ts` and `api/index.ts` (`maxDuration: 30`)
- **Required Environment Variables in Vercel Project Settings:**
  - `GROQ_API_KEY`
  - `GROQ_TEXT_MODEL=openai/gpt-oss-120b`
  - `GROQ_VISION_MODEL=qwen/qwen3.8-27b`
  - `SARVAM_API_KEY` (or `GOOGLE_TTS_API_KEY`) for regional voice playback
- **Serverless Notes:**
  - Vercel Serverless Functions have a **4.5 MB** request body limit; keep uploaded screenshots under ~3 MB.
  - On Vercel, Feed writes default to `/tmp/mosamukta-feed-db.json` (ephemeral across cold starts).

## Troubleshooting

- **Groq AI Unavailable:** Verify `GROQ_API_KEY` is set in `.env` (local) or Vercel's **Environment Variables** (without quotes) and run **Settings → Test Groq Connection**.
- **Regional Voice Unavailable:** Set `SARVAM_API_KEY` or `GOOGLE_TTS_API_KEY` on the server for `kn-IN`, `te-IN`, `hi-IN`, `ta-IN`, and `en-IN` playback without requiring OS voices.
- **Unknown `/api/*` routes:** All `/api/*` routes return JSON `404` errors if unmatched.
