// What the visitor chose, kept in this browser only. The boards are kept as the address's token (src/url.ts).

import { useSyncExternalStore } from "react";
import { DEFAULT_WINDOW } from "./data/rate";
import type { Theme } from "./theme";
import { decodeSelection, emptyBoard, type Selection } from "./url";

/** Several boards side by side, or each across the page's width, one under another. */
export type Layout = "side" | "wide";

export interface Settings {
  // null follows the system's colours.
  theme: Theme | null;
  layout: Layout;
  /** The last boards, as encodeSelection writes them. */
  selection?: string;
}

// index.html reads `theme` from this key too, before the first paint.
const KEY = "settings:v1";
const DEFAULTS: Settings = { theme: null, layout: "side" };

/** What was saved, with anything unknown or missing at its default. */
export function readSettings(saved: unknown): Settings {
  if (!saved || typeof saved !== "object") return DEFAULTS;
  const s = saved as Record<string, unknown>;
  return {
    theme: s.theme === "light" || s.theme === "dark" ? s.theme : null,
    layout: s.layout === "wide" ? "wide" : "side",
    selection: typeof s.selection === "string" ? s.selection : undefined,
  };
}

function load(): Settings {
  try {
    return readSettings(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

/** The boards last shown in this browser, or one empty board. */
export function savedSelection(s: Pick<Settings, "selection"> = current): Selection {
  return (s.selection ? decodeSelection(s.selection) : null) ?? { boards: [emptyBoard()], windowMin: DEFAULT_WINDOW };
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Not kept: the choice lasts until the page closes.
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
