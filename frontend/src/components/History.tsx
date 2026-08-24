"use client";

import { useEffect, useState } from "react";
import { clearHistory, deleteFromHistory, getHistory, type HistoryEntry } from "@/lib/history";
import { exportAsMarkdown, exportAsPdf } from "@/lib/export";

function formatDate(ts: number) {
  return new Date(ts).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function History({
  refreshKey,
  onSelect,
}: {
  refreshKey: number;
  onSelect: (entry: HistoryEntry) => void;
}) {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    setEntries(getHistory());
  }, [refreshKey]);

  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-ink-line bg-ink-raised p-6 text-center">
        <p className="font-mono text-xs text-slate-dim">
          Summaries you generate will be saved here, on this device.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-ink-line bg-ink-raised p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-mono text-xs uppercase tracking-[0.15em] text-slate-dim">
          History ({entries.length})
        </p>
        <button
          onClick={() => {
            clearHistory();
            setEntries([]);
          }}
          className="font-mono text-xs text-slate-dim underline decoration-dotted hover:text-parchment"
        >
          Clear all
        </button>
      </div>

      <ul className="max-h-96 space-y-1 overflow-y-auto">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="group flex items-center gap-2 rounded-md px-2 py-2 hover:bg-ink"
          >
            <button
              onClick={() => onSelect(entry)}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate font-[family-name:var(--font-display)] text-sm text-parchment">
                {entry.title || "Pasted text"}
              </p>
              <p className="font-mono text-[10px] text-slate-dim">{formatDate(entry.createdAt)}</p>
            </button>

            <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                title="Export Markdown"
                onClick={() => exportAsMarkdown(entry)}
                className="rounded p-1.5 font-mono text-[10px] text-slate-dim hover:bg-ink-line hover:text-seal"
              >
                MD
              </button>
              <button
                title="Export PDF"
                onClick={() => exportAsPdf(entry)}
                className="rounded p-1.5 font-mono text-[10px] text-slate-dim hover:bg-ink-line hover:text-seal"
              >
                PDF
              </button>
              <button
                title="Delete"
                onClick={() => setEntries(deleteFromHistory(entry.id))}
                className="rounded p-1.5 font-mono text-[10px] text-slate-dim hover:bg-ink-line hover:text-red-400"
              >
                ✕
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
