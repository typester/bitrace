// The selection in the address, so that a link or a bookmark opens the same race:
// ?skill=Hunting&players=typester,Kaplosion,Ques&window=10

import { DEFAULT_WINDOW, WINDOWS, type WindowMinutes } from "./data/rate";

export interface Selection {
  skill: string | null;
  players: string[];
  windowMin: WindowMinutes;
}

export const MAX_PLAYERS = 30;
const NAME = /^[\p{L}\p{N}_]{1,32}$/u;

/** Names trimmed, valid, each once (case aside), in their first order, at most MAX_PLAYERS. */
export function cleanPlayers(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = raw.trim();
    const key = name.toLowerCase();
    if (!NAME.test(name) || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_PLAYERS) break;
  }
  return out;
}

function windowOf(v: string | null): WindowMinutes | null {
  const n = Number(v);
  return (WINDOWS as readonly number[]).includes(n) ? (n as WindowMinutes) : null;
}

/** The selection an address holds, or null when it names neither a skill nor players. */
export function parseSearch(search: string): Selection | null {
  const q = new URLSearchParams(search);
  const skill = q.get("skill")?.trim() || null;
  const players = cleanPlayers((q.get("players") ?? "").split(","));
  if (!skill && !players.length) return null;
  return { skill, players, windowMin: windowOf(q.get("window")) ?? DEFAULT_WINDOW };
}

export function searchOf(sel: Selection): string {
  const parts: string[] = [];
  if (sel.skill) parts.push(`skill=${encodeURIComponent(sel.skill)}`);
  if (sel.players.length) parts.push(`players=${sel.players.map(encodeURIComponent).join(",")}`);
  if (sel.windowMin !== DEFAULT_WINDOW) parts.push(`window=${sel.windowMin}`);
  return parts.length ? `?${parts.join("&")}` : "";
}
