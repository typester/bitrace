// What the visitor chose, kept in this browser only. The boards are kept as the address's token (src/url.ts).

import { useSyncExternalStore } from "react";
import { DEFAULT_WINDOW } from "./data/rate";
import type { Theme } from "./theme";
import { decodeSelection, emptyBoard, type Selection } from "./url";

export interface Settings {
  // null follows the system's colours.
  theme: Theme | null;
  /** The last boards, as encodeSelection writes them. */
  selection?: string;
}

// index.html reads `theme` from this key too, before the first paint.
const KEY = "settings:v1";
const DEFAULTS: Settings = { theme: null };

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved || typeof saved !== "object") return DEFAULTS;
    return {
      theme: saved.theme === "light" || saved.theme === "dark" ? saved.theme : null,
      selection: typeof saved.selection === "string" ? saved.selection : undefined,
    };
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
export function savedSelection(s: Settings = current): Selection {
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
