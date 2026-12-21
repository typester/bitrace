// The race: boards side by side, each ranking its players by a skill, Total XP or Total level. Every player is followed
// once however many boards hold them, live in the region their character is in: idc-global tells the region
// (user_region_state by account identity), and a feed for each region module holds those players' skills, actions and
// sign-in. XP an hour comes from what each gained while the page was open.

import { levelOf, xpForLevel } from "@/levels";
import { Feed, type FeedEvent, type FeedInfo } from "@/relay/feed";
import { query } from "@/relay/oneshot";
import { RELAYS } from "@/relay/relays";
import { shapesFor, type Row, type Shape } from "@/relay/schema";
import { savedSelection, updateSettings } from "@/settings";
import {
  addBoard,
  addPlayerTo,
  allPlayers,
  encodeSelection,
  removeBoard,
  removePlayerFrom,
  searchOf,
  selectionOf,
  setBoardSkill,
  TOTAL_LEVEL,
  TOTAL_XP,
  type Selection,
} from "@/url";
import {
  activitySkill,
  actionRowOf,
  currentActivity,
  nowText,
  splitVerb,
  type ActionRow,
  type Activity,
  type ActivityText,
} from "./activity";
import { craftName, Descs, GLOBAL_MODULE, type Skill } from "./descs";
import { lookUp, type FoundPlayer } from "./player";
import { XpTracker, type WindowMinutes } from "./rate";
import { countedSkills, totalLevel, totalXp } from "./totals";

const REGION_TABLES = ["experience_state", "player_action_state", "signed_in_player_state", "enemy_state"];
const TICK_MS = 1000;
const LOOKUP_RETRY_MS = 15_000;
const TARGETS_KEPT = 500;

export type Lookup = "looking" | "found" | "missing" | "failed";

interface Entry {
  key: string;
  input: string;
  lookup: Lookup;
  found: FoundPlayer | null;
  module: string | null;
  stacks: Map<number, number> | null;
  actions: ActionRow[];
  online: boolean | null;
  tracker: XpTracker;
}

export interface PlayerChip {
  key: string;
  name: string;
  lookup: Lookup;
}

export type BoardKind = "skill" | "total-xp" | "total-level";

export interface BoardRow {
  key: string;
  name: string;
  online: boolean | null;
  /** The skill's level, or the total level on a Total board. */
  level: number;
  /** How far into the level, on a skill board. */
  pct: number | null;
  /** The skill's XP, or the total XP on a Total board. */
  xp: number;
  /** To the player above: XP, or levels on a Total level board. */
  behind: number | null;
  perHour: number | null;
  measuring: boolean;
  activity: ActivityText | null;
}

export interface BoardView {
  id: number;
  /** As picked: a skill's id, TOTAL_XP or TOTAL_LEVEL. */
  skill: number | null;
  /** null until a skill is picked and known. */
  kind: BoardKind | null;
  title: string | null;
  chips: PlayerChip[];
  rows: BoardRow[];
  /** The board's players that are not rows, after them. */
  unranked: Unranked[];
}

/**
 * A player the board can't rank: one whose name or data has not come yet, one on a board without a skill to rank by,
 * or a name no player has.
 */
export interface Unranked {
  key: string;
  name: string;
  state: "waiting" | "unranked" | "missing";
}

/** The players that are not among the rows, in the board's order: those still to come first, names not found last. */
export function unrankedOf(chips: readonly PlayerChip[], rowKeys: ReadonlySet<string>, ranking: boolean): Unranked[] {
  const pending: Unranked[] = [];
  const missing: Unranked[] = [];
  for (const c of chips) {
    if (rowKeys.has(c.key)) continue;
    if (c.lookup === "missing") missing.push({ key: c.key, name: c.name, state: "missing" });
    else pending.push({ key: c.key, name: c.name, state: ranking ? "waiting" : "unranked" });
  }
  return [...pending, ...missing];
}

export interface Snapshot {
  selection: Selection;
  skills: Skill[];
  boards: BoardView[];
  /** Different players on the page. */
  players: number;
  info: FeedInfo;
}

const STATUS_ORDER: FeedInfo["status"][] = ["live", "connecting", "reconnecting", "offline"];

/** The feed status to show: the worst of them. */
export function combinedInfo(infos: FeedInfo[]): FeedInfo {
  let worst: FeedInfo = { status: "live", relay: RELAYS[0].name };
  for (const info of infos) if (STATUS_ORDER.indexOf(info.status) > STATUS_ORDER.indexOf(worst.status)) worst = info;
  return worst;
}

export interface Ranked {
  key: string;
  name: string;
  xp: number;
  level: number;
}

/** Highest first (by XP, or by level then XP), ties by name; each with what it trails the one above by. */
export function rank<T extends Ranked>(rows: T[], by: "xp" | "level" = "xp"): (T & { behind: number | null })[] {
  const score = (r: T) => (by === "level" ? r.level : r.xp);
  const sorted = [...rows].sort((a, b) => score(b) - score(a) || b.xp - a.xp || a.name.localeCompare(b.name));
  return sorted.map((r, i) => ({ ...r, behind: i === 0 ? null : score(sorted[i - 1]) - score(r) }));
}

/** How far into its level an XP total is, 0 to 1, by the game's curve. */
export function levelProgress(xp: number): { level: number; pct: number } {
  const level = levelOf(xp);
  const lo = xpForLevel(level);
  const hi = xpForLevel(level + 1);
  return { level, pct: hi > lo ? Math.min(1, Math.max(0, (xp - lo) / (hi - lo))) : 1 };
}

/** What a board ranks by, from what was picked; a skill counts once the game data knows it. */
export function boardKind(skill: number | null, skills: Skill[]): { kind: BoardKind | null; skillId: number | null; title: string | null } {
  if (skill === TOTAL_XP) return { kind: "total-xp", skillId: null, title: "Total XP" };
  if (skill === TOTAL_LEVEL) return { kind: "total-level", skillId: null, title: "Total level" };
  const found = skills.find((s) => s.id === skill);
  return found ? { kind: "skill", skillId: found.id, title: found.name } : { kind: null, skillId: null, title: null };
}

const sameIdentity = (a: string, b: string) => a.toLowerCase().replace(/^0x/, "") === b.toLowerCase().replace(/^0x/, "");

function stacksOf(row: Row): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of (row.experience_stacks as { skill_id: number; quantity: number }[]) ?? []) {
    out.set(Number(s.skill_id), Number(s.quantity));
  }
  return out;
}

function rowsFor(tables: Map<string, Map<string, Row>>, table: string, entityId: string): Row[] {
  return [...(tables.get(table)?.values() ?? [])].filter((r) => String(r.entity_id) === entityId);
}

interface Doing {
  text: ActivityText;
  skillId: number | null;
}

export class Race {
  private selection: Selection;
  private boardIds: number[];
  private nextBoardId = 1;
  private entries = new Map<string, Entry>();
  private descs: Descs;
  private globalFeed: Feed | null = null;
  private feeds = new Map<string, Feed>();
  private infos = new Map<string, FeedInfo>();
  private enemyTypes = new Map<string, number | null>();
  private wantedTargets = new Map<string, Set<string>>();
  private targetTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private snap: Snapshot;
  private rebuildTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.selection = selectionOf(location.search) ?? savedSelection();
    this.boardIds = this.selection.boards.map(() => this.nextBoardId++);
    this.descs = new Descs(() => this.schedule());
    this.persist();
    this.syncEntries();
    this.snap = this.build(Date.now());
    setInterval(() => this.tick(), TICK_MS);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snap;

  setWindow(windowMin: WindowMinutes) {
    this.update({ ...this.selection, windowMin });
  }

  setSkill(index: number, skill: number) {
    this.update(setBoardSkill(this.selection, index, skill));
  }

  addBoard() {
    const next = addBoard(this.selection);
    if (!next) return;
    this.boardIds.push(this.nextBoardId++);
    this.update(next);
  }

  removeBoard(index: number) {
    this.boardIds.splice(index, 1);
    if (!this.boardIds.length) this.boardIds.push(this.nextBoardId++);
    this.update(removeBoard(this.selection, index));
  }

  /** Adds a player to a board; false when the name is not a name, already there, or one too many for the page. */
  addPlayer(index: number, raw: string): boolean {
    const next = addPlayerTo(this.selection, index, raw);
    if (!next) return false;
    this.update(next);
    return true;
  }

  removePlayer(index: number, key: string) {
    this.update(removePlayerFrom(this.selection, index, key));
  }

  private update(selection: Selection) {
    this.selection = selection;
    this.persist();
    this.syncEntries();
    this.schedule();
  }

  private persist() {
    updateSettings({ selection: encodeSelection(this.selection) || undefined });
    const url = `${location.pathname}${searchOf(this.selection)}${location.hash}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, "", url);
  }

  /** One entry for each different player on the boards. */
  private syncEntries() {
    const wanted = allPlayers(this.selection.boards);
    const keys = new Set(wanted.map((n) => n.toLowerCase()));
    let removed = false;
    for (const key of [...this.entries.keys()]) {
      if (keys.has(key)) continue;
      this.entries.delete(key);
      removed = true;
    }
    for (const name of wanted) if (!this.entries.has(name.toLowerCase())) this.addEntry(name);
    if (removed) {
      this.syncGlobal();
      this.syncRegions();
    }
  }

  private addEntry(name: string) {
    const entry: Entry = {
      key: name.toLowerCase(),
      input: name,
      lookup: "looking",
      found: null,
      module: null,
      stacks: null,
      actions: [],
      online: null,
      tracker: new XpTracker(),
    };
    this.entries.set(entry.key, entry);
    this.lookUp(entry);
  }

  private isCurrent(entry: Entry) {
    return this.entries.get(entry.key) === entry;
  }

  private lookUp(entry: Entry) {
    entry.lookup = "looking";
    lookUp(entry.input).then(
      (found) => {
        if (!this.isCurrent(entry)) return;
        entry.found = found;
        entry.lookup = found ? "found" : "missing";
        if (found) this.syncGlobal();
        this.schedule();
      },
      () => {
        if (!this.isCurrent(entry)) return;
        entry.lookup = "failed";
        this.schedule();
        setTimeout(() => {
          if (this.isCurrent(entry) && entry.lookup === "failed") this.lookUp(entry);
        }, LOOKUP_RETRY_MS);
      },
    );
  }

  private syncGlobal() {
    const identities = [...new Set([...this.entries.values()].flatMap((e) => (e.found ? [e.found.identity] : [])))];
    if (!identities.length) {
      this.globalFeed?.close();
      this.globalFeed = null;
      this.infos.delete("global");
      return;
    }
    this.globalFeed ??= new Feed(
      GLOBAL_MODULE,
      ["user_region_state"],
      (e) => this.onGlobal(e),
      (info) => {
        this.infos.set("global", info);
        this.schedule();
      },
    );
    this.globalFeed.setQueries(identities.map((id) => `SELECT * FROM user_region_state WHERE identity = ${id}`));
  }

  private onGlobal(e: FeedEvent) {
    const rows = [...(e.tables.get("user_region_state")?.values() ?? [])];
    for (const entry of this.entries.values()) {
      if (!entry.found) continue;
      const row = rows.find((r) => sameIdentity(String(r.identity), entry.found!.identity));
      if (row) entry.module = `idc-${row.region_id}`;
    }
    this.syncRegions();
    this.schedule();
  }

  private syncRegions() {
    const byModule = new Map<string, Entry[]>();
    for (const e of this.entries.values()) {
      if (!e.found || !e.module) continue;
      byModule.set(e.module, [...(byModule.get(e.module) ?? []), e]);
    }
    for (const [module, feed] of this.feeds) {
      if (byModule.has(module)) continue;
      feed.close();
      this.feeds.delete(module);
      this.infos.delete(module);
    }
    for (const [module, players] of byModule) {
      let feed = this.feeds.get(module);
      if (!feed) {
        feed = new Feed(
          module,
          REGION_TABLES,
          (e) => this.onRegion(module, e),
          (info) => {
            this.infos.set(module, info);
            this.schedule();
          },
        );
        this.feeds.set(module, feed);
      }
      feed.setQueries(
        players.flatMap((p) => {
          const id = p.found!.entityId;
          return [
            `SELECT * FROM experience_state WHERE entity_id = ${id}`,
            `SELECT * FROM player_action_state WHERE entity_id = ${id}`,
            `SELECT * FROM signed_in_player_state WHERE entity_id = ${id}`,
          ];
        }),
      );
    }
  }

  private onRegion(module: string, e: FeedEvent) {
    const now = Date.now();
    for (const entry of this.entries.values()) {
      if (entry.module !== module || !entry.found) continue;
      const id = entry.found.entityId;
      const exp = rowsFor(e.tables, "experience_state", id)[0];
      if (!exp) continue;
      const stacks = stacksOf(exp);
      entry.tracker.observe(stacks, now, e.initial);
      entry.stacks = stacks;
      entry.actions = rowsFor(e.tables, "player_action_state", id).map(actionRowOf);
      entry.online = rowsFor(e.tables, "signed_in_player_state", id).length > 0;
    }
    this.schedule();
  }

  private tick() {
    const now = Date.now();
    for (const entry of this.entries.values()) {
      if (entry.module && this.infos.get(entry.module)?.status === "live" && entry.stacks) entry.tracker.confirm(now);
    }
    if (this.entries.size) this.schedule();
  }

  private wantTarget(module: string, target: string) {
    const set = this.wantedTargets.get(module) ?? new Set();
    set.add(target);
    this.wantedTargets.set(module, set);
    this.targetTimer ??= setTimeout(() => void this.readTargets(), 200);
  }

  /** The enemy type of each attack's target, read once (enemy_state keeps the type as its enum's variant). */
  private async readTargets() {
    this.targetTimer = null;
    const wanted = this.wantedTargets;
    this.wantedTargets = new Map();
    for (const [module, targets] of wanted) {
      const ids = [...targets].filter((t) => !this.enemyTypes.has(t));
      if (!ids.length) continue;
      try {
        const shapes = await shapesFor(module, REGION_TABLES);
        const rows = await query(module, REGION_TABLES, ids.map((t) => `SELECT * FROM enemy_state WHERE entity_id = ${t}`));
        const column = ((shapes.enemy_state?.shape as { p?: [string, Shape][] }).p ?? []).find(([n]) => n === "enemy_type")?.[1];
        const variants = column && typeof column === "object" && "s" in column ? column.s.map(([n]) => n.toLowerCase()) : [];
        for (const t of ids) {
          const row = rows.get("enemy_state")?.find((r) => String(r.entity_id) === t);
          const index = row ? variants.indexOf(String(row.enemy_type).toLowerCase()) : -1;
          this.enemyTypes.set(t, index >= 0 ? index : null);
        }
      } catch {
        // Asked again when the row is next drawn.
      }
    }
    while (this.enemyTypes.size > TARGETS_KEPT) this.enemyTypes.delete(this.enemyTypes.keys().next().value!);
    this.schedule();
  }

  private skillIdNamed(name: string): number | null {
    for (const s of this.descs.skills.values()) if (s.name === name) return s.id;
    return null;
  }

  /** What a player is doing and the skill it trains. */
  private doing(entry: Entry, activity: Activity): Doing {
    const d = this.descs;
    const enemyOf = (target: string) => {
      const type = this.enemyTypes.get(target);
      return type == null ? undefined : d.enemies.get(type);
    };
    const skillId = activitySkill(activity, {
      craftSkill: (id) => d.crafts.get(id)?.skillId,
      extractionSkill: (id) => d.extractions.get(id)?.skillId,
      targetSkill: (t) => enemyOf(t)?.skillId,
      construction: this.skillIdNamed("Construction"),
    });
    const shown = (label: string, detail = ""): Doing => ({ text: { label, detail, quiet: false }, skillId });
    switch (activity.kind) {
      case "idle":
        return { text: { label: "Idle", detail: "", quiet: true }, skillId: null };
      case "build":
        return shown("Building");
      case "terraform":
        return shown("Terraforming");
      case "craft": {
        const craft = d.crafts.get(activity.recipeId);
        if (!craft) {
          d.wantCraft(activity.recipeId);
          return shown("Crafting");
        }
        const name = craftName(craft, d.things);
        if (!name) return shown("Crafting");
        const { label, detail } = splitVerb(name);
        return shown(label, detail);
      }
      case "extract": {
        const e = d.extractions.get(activity.recipeId);
        if (!e) {
          d.wantExtraction(activity.recipeId);
          return shown("Gathering");
        }
        const skill = e.skillId !== null ? d.skills.get(e.skillId)?.name : undefined;
        return shown(skill ?? "Gathering", d.resources.get(e.resourceId) ?? "");
      }
      case "attack": {
        if (!this.enemyTypes.has(activity.target)) {
          if (entry.module) this.wantTarget(entry.module, activity.target);
          return shown("Attacking");
        }
        const enemy = enemyOf(activity.target);
        if (!enemy) return shown("Attacking");
        return shown(enemy.huntable ? "Hunting" : "Combat", enemy.name);
      }
    }
  }

  private schedule() {
    if (this.rebuildTimer) return;
    this.rebuildTimer = setTimeout(() => {
      this.rebuildTimer = null;
      this.snap = this.build(Date.now());
      this.listeners.forEach((l) => l());
    }, 60);
  }

  private build(now: number): Snapshot {
    const skills = [...this.descs.skills.values()].sort((a, b) => a.id - b.id);
    const counted = countedSkills(skills.map((s) => s.id));
    const windowMs = this.selection.windowMin * 60_000;
    const skillName = (id: number) => this.descs.skills.get(id)?.name;

    const doings = new Map<string, Doing>();
    for (const e of this.entries.values()) {
      if (!e.found || !e.stacks) continue;
      doings.set(
        e.key,
        e.online === false
          ? { text: { label: "Offline", detail: "", quiet: true }, skillId: null }
          : this.doing(e, currentActivity(e.actions, now)),
      );
    }

    const boards = this.selection.boards.map((sel, i): BoardView => {
      const { kind, skillId, title } = boardKind(sel.skill, skills);
      const entries = sel.players.flatMap((name) => {
        const e = this.entries.get(name.toLowerCase());
        return e ? [e] : [];
      });
      const chips = entries.map((e) => ({ key: e.key, name: e.found?.name ?? e.input, lookup: e.lookup }));
      const total = kind === "total-xp" || kind === "total-level";
      const ready = kind !== null && (!total || counted.length > 0);
      const loaded = entries.filter((e) => e.found && e.stacks);
      const rows: BoardRow[] = !ready
        ? []
        : rank(
            loaded.map((e) => {
              const stacks = e.stacks!;
              let level: number, pct: number | null, xp: number;
              if (total) {
                xp = totalXp(stacks, counted);
                level = totalLevel(stacks, counted);
                pct = null;
              } else {
                xp = stacks.get(skillId!) ?? 0;
                ({ level, pct } = levelProgress(xp));
              }
              const rate = total ? e.tracker.rateOf(counted, windowMs, now) : e.tracker.rate(skillId!, windowMs, now);
              const doing = doings.get(e.key);
              return {
                key: e.key,
                name: e.found!.name,
                online: e.online,
                level,
                pct,
                xp,
                perHour: rate.perHour,
                measuring: rate.measuring,
                activity: doing ? nowText(doing.text, doing.skillId, { total, skillId }, skillName) : null,
              };
            }),
            kind === "total-level" ? "level" : "xp",
          );
      return {
        id: this.boardIds[i],
        skill: sel.skill,
        kind,
        title,
        chips,
        rows,
        unranked: unrankedOf(chips, new Set(rows.map((r) => r.key)), kind !== null),
      };
    });

    return {
      selection: this.selection,
      skills,
      boards,
      players: this.entries.size,
      info: combinedInfo([...this.infos.values()]),
    };
  }
}

let race: Race | null = null;

export function getRace(): Race {
  race ??= new Race();
  return race;
}
