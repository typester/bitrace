// The boards in the address, so that a link or a bookmark opens the same race:
// ?b=Hunting:typester,Kaplosion,Ques&b=total-xp:typester,Ques&window=10
// The first form, ?skill=Hunting&players=typester,Kaplosion&window=10, opens as one board.

import { DEFAULT_WINDOW, WINDOWS, type WindowMinutes } from "./data/rate";

export const TOTAL_XP = "total-xp";
export const TOTAL_LEVEL = "total-level";

export interface BoardSelection {
  /** A skill's name, TOTAL_XP or TOTAL_LEVEL. */
  skill: string | null;
  players: string[];
}

export interface Selection {
  boards: BoardSelection[];
  windowMin: WindowMinutes;
}

/** Different players on the whole page, every board together. */
export const MAX_PLAYERS = 30;
const NAME = /^[\p{L}\p{N}_]{1,32}$/u;

export const emptyBoard = (): BoardSelection => ({ skill: null, players: [] });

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

/** Every board's players together, each once (case aside), in the order they first appear. */
export function allPlayers(boards: BoardSelection[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const b of boards) {
    for (const name of b.players) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

/** Boards cleaned, keeping no more than MAX_PLAYERS different players over all of them. */
export function cleanBoards(boards: BoardSelection[]): BoardSelection[] {
  const kept = new Set<string>();
  const out = boards.map((b) => {
    const players = cleanPlayers(b.players).filter((name) => {
      const key = name.toLowerCase();
      if (kept.has(key)) return true;
      if (kept.size >= MAX_PLAYERS) return false;
      kept.add(key);
      return true;
    });
    return { skill: b.skill?.trim() || null, players };
  });
  return out.length ? out : [emptyBoard()];
}

function windowOf(v: string | null): WindowMinutes | null {
  const n = Number(v);
  return (WINDOWS as readonly number[]).includes(n) ? (n as WindowMinutes) : null;
}

const isEmpty = (b: BoardSelection) => !b.skill && !b.players.length;

/** The selection an address holds, or null when it names no board. */
export function parseSearch(search: string): Selection | null {
  const q = new URLSearchParams(search);
  const windowMin = windowOf(q.get("window")) ?? DEFAULT_WINDOW;
  const params = q.getAll("b");
  let boards: BoardSelection[];
  if (params.length) {
    boards = params.map((p) => {
      const at = p.indexOf(":");
      const skill = at < 0 ? p : p.slice(0, at);
      const players = at < 0 ? [] : p.slice(at + 1).split(",");
      return { skill, players };
    });
  } else {
    boards = [{ skill: q.get("skill"), players: (q.get("players") ?? "").split(",") }];
  }
  boards = cleanBoards(boards).filter((b) => !isEmpty(b));
  return boards.length ? { boards, windowMin } : null;
}

export function searchOf(sel: Selection): string {
  const parts = sel.boards
    .filter((b) => !isEmpty(b))
    .map((b) => `b=${encodeURIComponent(b.skill ?? "")}:${b.players.map(encodeURIComponent).join(",")}`);
  if (parts.length && sel.windowMin !== DEFAULT_WINDOW) parts.push(`window=${sel.windowMin}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export function addBoard(sel: Selection): Selection {
  return { ...sel, boards: [...sel.boards, emptyBoard()] };
}

/** Takes a board away; the last one left is emptied instead. */
export function removeBoard(sel: Selection, index: number): Selection {
  const boards = sel.boards.filter((_, i) => i !== index);
  return { ...sel, boards: boards.length ? boards : [emptyBoard()] };
}

export function setBoardSkill(sel: Selection, index: number, skill: string): Selection {
  return { ...sel, boards: sel.boards.map((b, i) => (i === index ? { ...b, skill } : b)) };
}

/** Adds a player to a board; null when the name is not a name, already on that board, or one too many for the page. */
export function addPlayerTo(sel: Selection, index: number, raw: string): Selection | null {
  const [name] = cleanPlayers([raw]);
  const board = sel.boards[index];
  if (!name || !board) return null;
  const key = name.toLowerCase();
  if (board.players.some((p) => p.toLowerCase() === key)) return null;
  const everyone = allPlayers(sel.boards);
  if (!everyone.some((p) => p.toLowerCase() === key) && everyone.length >= MAX_PLAYERS) return null;
  return { ...sel, boards: sel.boards.map((b, i) => (i === index ? { ...b, players: [...b.players, name] } : b)) };
}

export function removePlayerFrom(sel: Selection, index: number, key: string): Selection {
  return {
    ...sel,
    boards: sel.boards.map((b, i) => (i === index ? { ...b, players: b.players.filter((p) => p.toLowerCase() !== key) } : b)),
  };
}
