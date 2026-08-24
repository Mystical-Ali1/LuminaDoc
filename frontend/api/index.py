"""
LuminaDoc backend — FastAPI app.
Handles PDF/text upload, extraction, and summarization via Google Gemini,
using Google's native `google-genai` SDK (not the OpenAI-compatibility
layer, which has had intermittent auth issues with some keys).

    GEMINI_API_KEY=...      required — get a free key at https://aistudio.google.com
    LUMINADOC_MODEL=...     optional override (default: gemini-3.6-flash)

Run locally:
    uvicorn api.index:app --reload --port 8000

Deployed on Vercel as a Python serverless function (see vercel.json).
"""
import os
import io
import json
import asyncio
from typing import Optional

from dotenv import load_dotenv

# Load variables from a .env file in the api/ directory, if one exists.
# This has no effect on Vercel — env vars there come from project settings —
# but makes local dev simpler than exporting vars by hand each session.
load_dotenv()

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import pdfplumber
from google import genai
from google.genai import types as genai_types

app = FastAPI(title="LuminaDoc API")

# CORS — allow the Next.js frontend to call this API.
# Tighten allow_origins to your deployed frontend URL before shipping to prod.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    raise RuntimeError(
        "GEMINI_API_KEY is not set. Get a free key at https://aistudio.google.com "
        "and put it in api/.env (copy api/.env.example) or your Vercel project's "
        "Environment Variables."
    )

client = genai.Client(api_key=GEMINI_API_KEY)

MODEL = os.environ.get("LUMINADOC_MODEL", "gemini-3.6-flash")

# Gemini 2.5 Flash's free tier allows up to a ~1M-token context window, so
# the vast majority of real documents fit in a single call — chunking is a
# rare fallback, not the common path.
SINGLE_PASS_CHAR_LIMIT = int(os.environ.get("SINGLE_PASS_CHAR_LIMIT", 250_000))

# Target size per chunk when splitting a long document that exceeds the
# single-pass limit above.
CHUNK_CHAR_TARGET = int(os.environ.get("CHUNK_CHAR_TARGET", 200_000))
CHUNK_OVERLAP_CHARS = int(os.environ.get("CHUNK_OVERLAP_CHARS", 1_000))

# Hard ceiling on total input size, mainly to bound cost/latency on pathological uploads.
MAX_TOTAL_CHARS = int(os.environ.get("MAX_TOTAL_CHARS", 2_000_000))

# Caps how many chunk requests are in flight at once, so a large document
# doesn't fire everything in parallel and trip a rate limit.
MAX_CONCURRENT_CHUNK_REQUESTS = int(os.environ.get("MAX_CONCURRENT_CHUNK_REQUESTS", 5))

SYSTEM_PROMPT = """You are LuminaDoc, an expert at distilling long official reports and \
technical documents into clear, faithful summaries. Given input text, produce:

1. A short (2-3 sentence) overview of what the document is about.
2. 5-10 smart bullet points capturing the most important facts, findings, decisions, or numbers.
3. A short "Key Details" section for anything a reader should not miss \
(dates, figures, obligations, risks, deadlines).

Be accurate — never invent facts not present in the text. If the document is too short or \
lacks substantive content, say so plainly instead of padding the output.

Respond ONLY with valid JSON in this exact shape, no markdown fences, no preamble:
{
  "overview": "string",
  "bullets": ["string", ...],
  "key_details": ["string", ...]
}
"""

CHUNK_SYSTEM_PROMPT = """You are LuminaDoc, distilling one section of a larger official \
report or technical document. You are NOT seeing the whole document — only this section, \
which may start or end mid-thought.

Extract, in your own compact notes:
- The most important facts, findings, decisions, or numbers in THIS section only.
- Any dates, figures, obligations, risks, or deadlines mentioned in THIS section.

Be accurate — never invent facts not present in the text. Write terse notes, not full \
sentences with filler. This output will be combined with notes from other sections later, \
so do not add a preamble, conclusion, or reference to "this section."

Respond ONLY with valid JSON in this exact shape, no markdown fences, no preamble:
{
  "notes": ["string", ...]
}
"""

REDUCE_SYSTEM_PROMPT = """You are LuminaDoc. You are given compact notes extracted from \
consecutive sections of one long official report or technical document, in order. Combine \
them into a single coherent summary of the WHOLE document, as if you had read it end to end.

Produce:
1. A short (2-3 sentence) overview of what the document is about, as a whole.
2. 5-10 smart bullet points capturing the most important facts, findings, decisions, or \
numbers across the entire document. Merge duplicate or overlapping points from different \
sections into one; do not repeat the same fact twice.
3. A short "Key Details" section for anything a reader should not miss \
(dates, figures, obligations, risks, deadlines), deduplicated across sections.

Be accurate — never invent facts not present in the notes.

Respond ONLY with valid JSON in this exact shape, no markdown fences, no preamble:
{
  "overview": "string",
  "bullets": ["string", ...],
  "key_details": ["string", ...]
}
"""


class SummarizeTextRequest(BaseModel):
    text: str
    title: Optional[str] = None


class SummaryResponse(BaseModel):
    title: Optional[str] = None
    overview: str
    bullets: list[str]
    key_details: list[str]
    chunked: bool = False
    chunk_count: int = 1


def extract_text_from_pdf(file_bytes: bytes) -> str:
    text_parts = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text() or ""
            if page_text.strip():
                text_parts.append(page_text)
    return "\n\n".join(text_parts)


def split_into_chunks(text: str) -> list[str]:
    """Split text into ~CHUNK_CHAR_TARGET-sized pieces on paragraph boundaries
    where possible, with a small character overlap between consecutive chunks
    so facts near a boundary aren't lost to either side."""
    if len(text) <= CHUNK_CHAR_TARGET:
        return [text]

    paragraphs = text.split("\n\n")
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        # A single paragraph longer than the target gets hard-split on its own.
        if len(para) > CHUNK_CHAR_TARGET:
            if current:
                chunks.append(current)
                current = ""
            for i in range(0, len(para), CHUNK_CHAR_TARGET):
                chunks.append(para[i : i + CHUNK_CHAR_TARGET])
            continue

        candidate = f"{current}\n\n{para}" if current else para
        if len(candidate) > CHUNK_CHAR_TARGET and current:
            chunks.append(current)
            current = para
        else:
            current = candidate

    if current:
        chunks.append(current)

    # Stitch in overlap: prepend the tail of the previous chunk to each chunk
    # after the first, so section-boundary facts appear in both neighbors.
    overlapped = [chunks[0]]
    for prev, cur in zip(chunks, chunks[1:]):
        tail = prev[-CHUNK_OVERLAP_CHARS:]
        overlapped.append(f"{tail}\n\n{cur}")

    return overlapped


async def _call_json(system_prompt: str, user_content: str, retries: int = 3) -> dict:
    """Call Gemini and parse its JSON response. Retries with backoff on
    rate-limit errors (429), a normal condition to recover from on a free
    tier rather than a hard failure."""
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=user_content,
                config=genai_types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.3,
                    response_mime_type="application/json",
                ),
            )
            raw = response.text
            return json.loads(raw)
        except json.JSONDecodeError:
            raise
        except Exception as e:
            is_rate_limit = "429" in str(e) or "RESOURCE_EXHAUSTED" in str(e)
            last_error = e
            if is_rate_limit and attempt < retries - 1:
                await asyncio.sleep(2 ** attempt * 1.5)  # 1.5s, 3s, 6s
                continue
            raise
    raise last_error  # pragma: no cover — loop always returns or raises above


_chunk_semaphore = asyncio.Semaphore(MAX_CONCURRENT_CHUNK_REQUESTS)


async def _map_chunk(chunk: str, index: int, total: int) -> str:
    async with _chunk_semaphore:
        try:
            data = await _call_json(CHUNK_SYSTEM_PROMPT, chunk)
            notes = data.get("notes", [])
        except Exception as e:
            # A single failed chunk shouldn't sink the whole summary — note the gap
            # and let the reduce step work with everything else.
            return f"[Section {index + 1} of {total} could not be processed: {e}]"

    formatted = "\n".join(f"- {n}" for n in notes)
    return f"Section {index + 1} of {total}:\n{formatted}"


async def summarize_text(text: str, title: Optional[str] = None) -> SummaryResponse:
    if not text or not text.strip():
        raise HTTPException(status_code=400, detail="No extractable text found.")

    if len(text) > MAX_TOTAL_CHARS:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Document is too long ({len(text):,} characters). "
                f"LuminaDoc currently supports up to {MAX_TOTAL_CHARS:,} characters."
            ),
        )

    # Short-circuit: small enough to summarize in a single pass.
    if len(text) <= SINGLE_PASS_CHAR_LIMIT:
        try:
            data = await _call_json(SYSTEM_PROMPT, text)
        except json.JSONDecodeError:
            raise HTTPException(status_code=502, detail="Model returned invalid JSON.")
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Summarization failed: {e}")

        return SummaryResponse(
            title=title,
            overview=data.get("overview", ""),
            bullets=data.get("bullets", []),
            key_details=data.get("key_details", []),
            chunked=False,
            chunk_count=1,
        )

    # Long document: map each chunk to compact notes in parallel, then reduce.
    chunks = split_into_chunks(text)
    try:
        chunk_notes = await asyncio.gather(
            *(_map_chunk(c, i, len(chunks)) for i, c in enumerate(chunks))
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Summarization failed: {e}")

    combined_notes = "\n\n".join(chunk_notes)

    try:
        data = await _call_json(REDUCE_SYSTEM_PROMPT, combined_notes)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Model returned invalid JSON during merge.")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Summarization merge failed: {e}")

    return SummaryResponse(
        title=title,
        overview=data.get("overview", ""),
        bullets=data.get("bullets", []),
        key_details=data.get("key_details", []),
        chunked=True,
        chunk_count=len(chunks),
    )


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/summarize/text", response_model=SummaryResponse)
async def summarize_text_endpoint(payload: SummarizeTextRequest):
    return await summarize_text(payload.text, payload.title)


@app.post("/api/summarize/file", response_model=SummaryResponse)
async def summarize_file_endpoint(file: UploadFile = File(...)):
    file_bytes = await file.read()

    if file.filename.lower().endswith(".pdf"):
        text = extract_text_from_pdf(file_bytes)
    elif file.filename.lower().endswith((".txt", ".md")):
        text = file_bytes.decode("utf-8", errors="ignore")
    else:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload a PDF, TXT, or MD file.",
        )

    return await summarize_text(text, title=file.filename)
