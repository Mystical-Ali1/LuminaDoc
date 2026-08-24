# LuminaDoc

Turn dense official reports and technical documents into smart bullet points and key details.

## Stack

- **Frontend**: Next.js (App Router) + TypeScript + Tailwind CSS
- **Backend**: FastAPI, deployed as a Vercel Python serverless function
- **Parsing**: `pdfplumber` for PDF text extraction
- **AI**: Google Gemini (`gemini-3.6-flash`), via Google's native `google-genai` SDK — free, no credit card, huge context window.

## Changelog

**Structure and deployment fixes, most recent first:**

- **Restructured the repo — `api/` now lives inside `frontend/`, not as a sibling folder.** This matches Vercel's officially supported "Next.js + Python API" pattern (see `vercel/examples/python/nextjs-flask`). `frontend/` is now the single project root Vercel builds from; there's no separate top-level `vercel.json` or manual `outputDirectory`/`installCommand` overrides — Vercel auto-detects both the Next.js app and the Python function with zero configuration. This fixes two earlier deploy failures: `next: command not found` (Vercel was installing at the wrong root) and a homepage `404: NOT_FOUND` (a manual `outputDirectory` override was disabling Vercel's Next.js framework integration).
- **Routing `/api/*` now goes through `next.config.ts`, not `vercel.json`.** In production, Vercel auto-detects `frontend/api/index.py` as a serverless function and resolves `/api/*` to it natively. In local dev, `next.config.ts` rewrites `/api/*` to `http://127.0.0.1:8000` (where `uvicorn` runs) — mirroring how the official Next.js + Flask/FastAPI starter templates do it.
- **Switched from `gemini-2.5-flash` to `gemini-3.6-flash`.** Google retired 2.5 Flash for new API keys — it now returns a `404 NOT_FOUND` telling you to migrate. 3.6 Flash is Google's current stable, general-purpose Flash model. Confirmed against Google's live model list at [ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models) — if you hit a 404 again in the future, that page has the current model table.
- **Switched from the OpenAI-compatibility endpoint to Google's native `google-genai` SDK.** The compat endpoint (`https://generativelanguage.googleapis.com/v1beta/openai/`) had a known, documented bug rejecting valid API keys with a `400 API_KEY_INVALID` error for some accounts. The native SDK (`google.genai.Client`) doesn't have this issue and is the officially recommended path.
- **Dropped Groq and OpenAI as providers.** The app is now Gemini-only — simpler code, one thing to configure, one thing that can go wrong.
- **Added a local `.env` loader (`python-dotenv`).** The backend reads `frontend/api/.env` automatically — no need to `export` the key by hand each session.

## Project structure

```
luminadoc/
├── README.md
└── frontend/                  # Vercel project root — deploy this folder
    ├── vercel.json             # (none needed — zero-config)
    ├── next.config.ts          # rewrites /api/* to localhost:8000 in dev
    ├── package.json
    ├── api/                    # Python serverless function (auto-detected by Vercel)
    │   ├── index.py             # FastAPI app — /api/summarize/text, /api/summarize/file
    │   ├── requirements.txt
    │   └── .env.example         # copy to .env and fill in GEMINI_API_KEY
    └── src/
        ├── app/page.tsx
        ├── components/Hero.tsx
        ├── components/Summarizer.tsx
        ├── components/History.tsx
        └── lib/
            ├── api.ts             # Calls /api/* (relative — works in both dev and prod)
            ├── history.ts         # localStorage-backed summary history
            └── export.ts          # Markdown / PDF export (client-side, via jsPDF)
```

## History & export

Every summary you generate is saved to the browser's `localStorage` (last 50, most recent first) — no account or backend needed. From the history list or the result panel you can:

- **Export .md** — downloads a Markdown file
- **Export .pdf** — downloads a formatted PDF (generated client-side with `jsPDF`)
- **Delete** a single entry, or **Clear all**

History is per-browser and per-device — it won't sync across devices or survive clearing site data. If you later want cross-device history, swap `lib/history.ts` for calls to a real database (e.g. Supabase/Postgres) behind a new `/api/history` route.

## AI provider

LuminaDoc uses Google Gemini exclusively (`gemini-3.6-flash` by default), via Google's official `google-genai` Python SDK.

Get a free key at [aistudio.google.com](https://aistudio.google.com): sign in with a Google account, click "Get API Key" — instant, no card, no phone verification. Set it as `GEMINI_API_KEY`.

Override the model with `LUMINADOC_MODEL` if you want a different one — e.g. `gemini-3.7-flash` (newest, tuned for coding/agentic tasks) or `gemini-3.5-flash-lite` (cheaper, higher-throughput, still a huge context window, slightly less capable reasoning). The full current model list is at [ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models).

**On rate limits:** check current numbers directly at [ai.google.dev/gemini-api/docs/rate-limits](https://ai.google.dev/gemini-api/docs/rate-limits) — free-tier limits vary by model and change over time, so a number printed here could go stale. If you hit a `429`, `api/index.py` already retries automatically with backoff.

## Local development

**1. Backend**

```bash
cd frontend/api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # then edit .env and paste your real GEMINI_API_KEY
uvicorn index:app --reload --port 8000
```

The backend loads `frontend/api/.env` automatically (via `python-dotenv`). `.env` is gitignored, so it's safe to put your real key there. If `GEMINI_API_KEY` isn't set, the app fails immediately on startup with a clear message.

**2. Frontend** (separate terminal)

```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:3000`. `next.config.ts` rewrites any request to `/api/*` to your local backend at `http://127.0.0.1:8000` — no extra env vars to set.

## Deploying to Vercel

1. Push this repo to GitHub.
2. Import it in Vercel. **Set the project's Root Directory to `frontend`** — this is the key step, since `frontend/` (not the repo root) is what Vercel should build. Vercel then auto-detects both the Next.js app and `api/index.py` with no `vercel.json` needed.
3. Set `GEMINI_API_KEY` in the project's Environment Variables (Settings → Environment Variables).
4. Deploy.
5. Verify: hit `https://your-project.vercel.app/api/health` first (should return `{"status":"ok"}`), then load the homepage.

## API

- `POST /api/summarize/text` — `{ text: string, title?: string }` → `SummaryResponse`
- `POST /api/summarize/file` — multipart file upload (`.pdf`, `.txt`, `.md`) → `SummaryResponse`

```ts
type SummaryResponse = {
  title?: string | null;
  overview: string;
  bullets: string[];
  key_details: string[];
  chunked?: boolean;
  chunk_count?: number;
};
```

## Long documents

Documents up to `SINGLE_PASS_CHAR_LIMIT` (250,000 characters by default) are summarized in a single pass — Gemini's huge context window means most real-world reports never need chunking. Beyond that, `api/index.py` splits the text into overlapping chunks along paragraph boundaries, maps a bounded number of chunks in parallel into compact notes, then merges those into one coherent summary (`chunked: true` / `chunk_count` are included in the response and shown in the UI). Rate-limit errors are retried automatically with exponential backoff. Documents over `MAX_TOTAL_CHARS` (2,000,000 characters by default) are rejected with a clear error. All of these are tunable via env vars or directly in `api/index.py`.

## Troubleshooting

- **`sh: line 1: next: command not found` / build exits with code 127** — usually means Vercel's Root Directory isn't set to `frontend`. Check Project Settings → General → Root Directory.
- **Homepage `404: NOT_FOUND` after a successful-looking deploy** — usually a leftover `vercel.json` with a manual `outputDirectory` or `buildCommand` override, which disables Vercel's automatic Next.js framework detection. This repo doesn't ship a `vercel.json` at all — if you added one back, remove it and let Vercel auto-detect.
- **`404 NOT_FOUND ... no longer available to new users`** (from Gemini, not Vercel) — the model in `LUMINADOC_MODEL` has been retired. Check [ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models) for the current list.
- **`Missing credentials` / `api_key must be set`** — `GEMINI_API_KEY` isn't visible to the process running uvicorn. Confirm it's in `frontend/api/.env`, and that you ran `uvicorn` from inside `frontend/api/`.
- **`429` rate-limit errors during a summary** — expected occasionally on the free tier; the app retries automatically. If they persist, check your quota at [ai.google.dev/gemini-api/docs/rate-limits](https://ai.google.dev/gemini-api/docs/rate-limits).

## Next steps / ideas

- Cross-device history via a real database (Supabase/Postgres) instead of localStorage
- Support `.docx` input
