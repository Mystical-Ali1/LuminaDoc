import type { SummaryResponse } from "./api";

export type HistoryEntry = SummaryResponse & {
  id: string;
  createdAt: number;
  sourceType: "paste" | "upload";
};

const STORAGE_KEY = "luminadoc:history";
const MAX_ENTRIES = 50;

function isBrowser() {
  return typeof window !== "undefined";
}

export function getHistory(): HistoryEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function saveToHistory(
  summary: SummaryResponse,
  sourceType: "paste" | "upload"
): HistoryEntry {
  const entry: HistoryEntry = {
    ...summary,
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    sourceType,
  };

  if (isBrowser()) {
    try {
      const existing = getHistory();
      const next = [entry, ...existing].slice(0, MAX_ENTRIES);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // localStorage full or unavailable — history just won't persist this entry.
    }
  }

  return entry;
}

export function deleteFromHistory(id: string): HistoryEntry[] {
  const next = getHistory().filter((e) => e.id !== id);
  if (isBrowser()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function clearHistory(): void {
  if (isBrowser()) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}
