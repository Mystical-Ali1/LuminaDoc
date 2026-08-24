"use client";

import { useCallback, useRef, useState } from "react";
import { summarizeFile, summarizeText, type SummaryResponse } from "@/lib/api";
import { saveToHistory } from "@/lib/history";
import { exportAsMarkdown, exportAsPdf } from "@/lib/export";
import History from "./History";

type Mode = "paste" | "upload";
type Status = "idle" | "loading" | "error";

export default function Summarizer() {
  const [mode, setMode] = useState<Mode>("paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SummaryResponse | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canSubmit =
    status !== "loading" && ((mode === "paste" && text.trim().length > 0) || (mode === "upload" && file));

  const handleSubmit = useCallback(async () => {
    setStatus("loading");
    setError(null);
    setResult(null);
    try {
      const data =
        mode === "paste" ? await summarizeText(text) : await summarizeFile(file as File);
      setResult(data);
      setStatus("idle");
      saveToHistory(data, mode);
      setHistoryRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setStatus("error");
    }
  }, [mode, text, file]);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setFile(dropped);
      setMode("upload");
    }
  }, []);

  return (
    <section id="try-it" className="border-b border-ink-line px-6 py-20">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex items-baseline justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold text-parchment">
            Bring your document
          </h2>
          <div className="flex gap-1 rounded-md border border-ink-line bg-ink-raised p-1 font-mono text-xs">
            <button
              onClick={() => setMode("paste")}
              className={`rounded px-3 py-1.5 transition-colors ${
                mode === "paste" ? "bg-seal text-ink" : "text-slate hover:text-parchment"
              }`}
            >
              Paste text
            </button>
            <button
              onClick={() => setMode("upload")}
              className={`rounded px-3 py-1.5 transition-colors ${
                mode === "upload" ? "bg-seal text-ink" : "text-slate hover:text-parchment"
              }`}
            >
              Upload file
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          {/* Input panel */}
          <div>
            {mode === "paste" ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste a report, memo, or technical passage here…"
                className="h-72 w-full resize-none rounded-lg border border-ink-line bg-ink-raised p-4 font-[family-name:var(--font-display)] text-sm leading-relaxed text-parchment placeholder:text-slate-dim focus:border-seal focus:outline-none"
              />
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex h-72 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-4 text-center transition-colors ${
                  dragActive ? "border-seal bg-ink-raised" : "border-ink-line bg-ink-raised hover:border-slate-dim"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
                {file ? (
                  <>
                    <p className="font-mono text-sm text-seal">{file.name}</p>
                    <p className="mt-1 font-mono text-xs text-slate-dim">
                      {(file.size / 1024).toFixed(0)} KB — click to replace
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-[family-name:var(--font-display)] text-parchment">
                      Drop a PDF, TXT, or MD file
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-dim">or click to browse</p>
                  </>
                )}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="mt-4 w-full rounded-md bg-seal py-3 font-mono text-sm font-medium text-ink transition-colors hover:bg-seal-bright disabled:cursor-not-allowed disabled:opacity-40"
            >
              {status === "loading" ? "Distilling…" : "Summarize"}
            </button>

            {error && (
              <p className="mt-3 font-mono text-xs text-red-400">
                Couldn&apos;t summarize that: {error}
              </p>
            )}

            <div className="mt-8">
              <History
                refreshKey={historyRefresh}
                onSelect={(entry) => {
                  setResult(entry);
                  setStatus("idle");
                }}
              />
            </div>
          </div>

          {/* Result panel */}
          <div className="rounded-lg border border-ink-line bg-parchment p-6">
            {!result && status !== "loading" && (
              <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
                <p className="font-[family-name:var(--font-display)] text-slate-dim">
                  Your summary will appear here
                </p>
              </div>
            )}

            {status === "loading" && (
              <div className="flex h-full min-h-56 flex-col items-center justify-center gap-2 text-center">
                <div className="h-1 w-32 overflow-hidden rounded-full bg-parchment-dim">
                  <div className="h-full w-full animate-pulse bg-seal" />
                </div>
                <p className="font-mono text-xs text-slate-dim">Reading and distilling…</p>
              </div>
            )}

            {result && (
              <div>
                <div className="mb-4 flex items-start justify-between gap-3">
                  {result.title ? (
                    <p className="font-mono text-xs uppercase tracking-[0.15em] text-slate-dim">
                      {result.title}
                      {result.chunked && (
                        <span className="ml-2 text-seal">
                          · merged from {result.chunk_count} sections
                        </span>
                      )}
                    </p>
                  ) : (
                    <span />
                  )}
                  <div className="flex shrink-0 gap-2">
                    <button
                      onClick={() => exportAsMarkdown(result)}
                      className="rounded border border-ink-line/20 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-slate-dim hover:border-seal hover:text-seal"
                    >
                      Export .md
                    </button>
                    <button
                      onClick={() => exportAsPdf(result)}
                      className="rounded border border-ink-line/20 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-slate-dim hover:border-seal hover:text-seal"
                    >
                      Export .pdf
                    </button>
                  </div>
                </div>

                <p className="mb-6 font-[family-name:var(--font-display)] text-base italic leading-relaxed text-ink">
                  {result.overview}
                </p>

                <p className="mb-3 font-mono text-xs uppercase tracking-[0.15em] text-slate-dim">
                  Key points
                </p>
                <ul className="mb-6 space-y-2.5">
                  {result.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-seal" />
                      <span className="text-sm leading-relaxed text-ink">{b}</span>
                    </li>
                  ))}
                </ul>

                {result.key_details.length > 0 && (
                  <>
                    <p className="mb-3 font-mono text-xs uppercase tracking-[0.15em] text-slate-dim">
                      Don&apos;t miss
                    </p>
                    <ul className="space-y-2.5">
                      {result.key_details.map((d, i) => (
                        <li key={i} className="flex items-start gap-3">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />
                          <span className="text-sm leading-relaxed text-ink">{d}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
