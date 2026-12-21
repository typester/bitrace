// What the visitor chose, kept in this browser only. The selection also lives in the address (src/url.ts).

import { useSyncExternalStore } from "react";
import { DEFAULT_WINDOW, type WindowMinutes } from "./data/rate";
import type { Theme } from "./theme";

export interface Settings {
  // null follows the system's colours.
  theme: Theme | null;
  skill: string | null;
  players: string[];
  windowMin: WindowMinutes;
}

// index.html reads `theme` from this key too, before the first paint.
const KEY = "settings:v1";
const DEFAULTS: Settings = { theme: null, skill: null, players: [], windowMin: DEFAULT_WINDOW };

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return saved ? { ...DEFAULTS, ...saved } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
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
