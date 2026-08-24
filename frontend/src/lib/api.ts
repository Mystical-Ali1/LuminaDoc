export type SummaryResponse = {
  title?: string | null;
  overview: string;
  bullets: string[];
  key_details: string[];
  chunked?: boolean;
  chunk_count?: number;
};

// Requests go to relative /api/* paths. In dev, next.config.ts rewrites
// /api/* to the local FastAPI server (uvicorn on :8000, see README). In
// production on Vercel, api/index.py is auto-detected as a serverless
// function and /api/* resolves to it natively — no base URL needed either way.
const API_BASE = "";

export async function summarizeText(text: string, title?: string): Promise<SummaryResponse> {
  const res = await fetch(`${API_BASE}/api/summarize/text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, title }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Something went wrong." }));
    throw new Error(err.detail ?? "Something went wrong.");
  }

  return res.json();
}

export async function summarizeFile(file: File): Promise<SummaryResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE}/api/summarize/file`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Something went wrong." }));
    throw new Error(err.detail ?? "Something went wrong.");
  }

  return res.json();
}
