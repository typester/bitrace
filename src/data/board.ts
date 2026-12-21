// The race: the players picked, each followed live in the region their character is in. idc-global tells the region
// (user_region_state by account identity); a feed for each region module holds those players' skills, actions and
// sign-in. Rows are ranked by the chosen skill's XP; XP an hour comes from what each gained while the page was open.

import { levelOf, xpForLevel } from "@/levels";
import { Feed, type FeedEvent, type FeedInfo } from "@/relay/feed";
import { query } from "@/relay/oneshot";
import { RELAYS } from "@/relay/relays";
import { shapesFor, type Row, type Shape } from "@/relay/schema";
import { getSettings, updateSettings } from "@/settings";
import { cleanPlayers, MAX_PLAYERS, parseSearch, searchOf, type Selection } from "@/url";
import { actionRowOf, currentActivity, splitVerb, type ActionRow, type Activity, type ActivityText } from "./activity";
import { craftName, Descs, GLOBAL_MODULE, type Skill } from "./descs";
import { lookUp, type FoundPlayer } from "./player";
import { XpTracker, type WindowMinutes } from "./rate";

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

export interface BoardRow {
  key: string;
  name: string;
  online: boolean | null;
  level: number;
  pct: number;
  xp: number;
  behind: number | null;
  perHour: number | null;
  measuring: boolean;
  activity: ActivityText | null;
}

export interface Snapshot {
  selection: Selection;
  skills: Skill[];
  skillId: number | null;
  chips: PlayerChip[];
  rows: BoardRow[];
  /** Players found whose skills have not come yet. */
  waiting: number;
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
  xp: number;
  name: string;
}

/** Highest XP first, ties by name; each with the XP to the one above. */
export function rank<T extends Ranked>(rows: T[]): (T & { behind: number | null })[] {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name));
  return sorted.map((r, i) => ({ ...r, behind: i === 0 ? null : sorted[i - 1].xp - r.xp }));
}

/** How far into its level an XP total is, 0 to 1, by the game's curve. */
export function levelProgress(xp: number): { level: number; pct: number } {
  const level = levelOf(xp);
  const lo = xpForLevel(level);
  const hi = xpForLevel(level + 1);
  return { level, pct: hi > lo ? Math.min(1, Math.max(0, (xp - lo) / (hi - lo))) : 1 };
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

export class Board {
  private selection: Selection;
  private entries: Entry[] = [];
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
    const s = getSettings();
    this.selection = parseSearch(location.search) ?? {
      skill: s.skill,
      players: cleanPlayers(s.players ?? []),
      windowMin: s.windowMin,
    };
    this.descs = new Descs(() => this.schedule());
    this.persist();
    for (const name of this.selection.players) this.addEntry(name);
    this.snap = this.build(Date.now());
    setInterval(() => this.tick(), TICK_MS);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snap;

  setSkill(name: string) {
    this.selection = { ...this.selection, skill: name };
    this.persist();
    this.schedule();
  }

  setWindow(windowMin: WindowMinutes) {
    this.selection = { ...this.selection, windowMin };
    this.persist();
    this.schedule();
  }

  /** Adds a player by name; false when the name is not a name, already in, or the race is full. */
  addPlayer(raw: string): boolean {
    const [name] = cleanPlayers([raw]);
    if (!name || this.entries.some((e) => e.key === name.toLowerCase()) || this.entries.length >= MAX_PLAYERS) return false;
    this.selection = { ...this.selection, players: [...this.selection.players, name] };
    this.persist();
    this.addEntry(name);
    this.schedule();
    return true;
  }

  removePlayer(key: string) {
    this.entries = this.entries.filter((e) => e.key !== key);
    this.selection = { ...this.selection, players: this.selection.players.filter((p) => p.toLowerCase() !== key) };
    this.persist();
    this.syncGlobal();
    this.syncRegions();
    this.schedule();
  }

  private persist() {
    const { skill, players, windowMin } = this.selection;
    updateSettings({ skill, players, windowMin });
    const url = `${location.pathname}${searchOf(this.selection)}${location.hash}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, "", url);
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
    this.entries.push(entry);
    this.lookUp(entry);
  }

  private lookUp(entry: Entry) {
    entry.lookup = "looking";
    lookUp(entry.input).then(
      (found) => {
        if (!this.entries.includes(entry)) return;
        entry.found = found;
        entry.lookup = found ? "found" : "missing";
        if (found) this.syncGlobal();
        this.schedule();
      },
      () => {
        if (!this.entries.includes(entry)) return;
        entry.lookup = "failed";
        this.schedule();
        setTimeout(() => {
          if (this.entries.includes(entry) && entry.lookup === "failed") this.lookUp(entry);
        }, LOOKUP_RETRY_MS);
      },
    );
  }

  private syncGlobal() {
    const identities = [...new Set(this.entries.flatMap((e) => (e.found ? [e.found.identity] : [])))];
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
    for (const entry of this.entries) {
      if (!entry.found) continue;
      const row = rows.find((r) => sameIdentity(String(r.identity), entry.found!.identity));
      if (row) entry.module = `idc-${row.region_id}`;
    }
    this.syncRegions();
    this.schedule();
  }

  private syncRegions() {
    const byModule = new Map<string, Entry[]>();
    for (const e of this.entries) {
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
    for (const entry of this.entries) {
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
    for (const entry of this.entries) {
      if (entry.module && this.infos.get(entry.module)?.status === "live" && entry.stacks) entry.tracker.confirm(now);
    }
    if (this.entries.length) this.schedule();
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

  private activityText(entry: Entry, activity: Activity, skillId: number | null): ActivityText | null {
    const d = this.descs;
    const quiet = (label: string): ActivityText => ({ label, detail: "", note: null, quiet: true });
    const noteFor = (s: number | null) => (s !== null && s !== skillId ? (d.skills.get(s)?.name ?? null) : null);
    switch (activity.kind) {
      case "idle":
        return quiet("Idle");
      case "build":
        return { label: "Building", detail: "", note: null, quiet: false };
      case "terraform":
        return { label: "Terraforming", detail: "", note: null, quiet: false };
      case "craft": {
        const craft = d.crafts.get(activity.recipeId);
        if (!craft) {
          d.wantCraft(activity.recipeId);
          return { label: "Crafting", detail: "", note: null, quiet: false };
        }
        const name = craftName(craft, d.things);
        if (!name) return { label: "Crafting", detail: "", note: noteFor(craft.skillId), quiet: false };
        return { ...splitVerb(name), note: noteFor(craft.skillId), quiet: false };
      }
      case "extract": {
        const e = d.extractions.get(activity.recipeId);
        if (!e) {
          d.wantExtraction(activity.recipeId);
          return { label: "Gathering", detail: "", note: null, quiet: false };
        }
        const skill = e.skillId !== null ? d.skills.get(e.skillId)?.name : undefined;
        return { label: skill ?? "Gathering", detail: d.resources.get(e.resourceId) ?? "", note: null, quiet: false };
      }
      case "attack": {
        if (!this.enemyTypes.has(activity.target)) {
          if (entry.module) this.wantTarget(entry.module, activity.target);
          return { label: "Attacking", detail: "", note: null, quiet: false };
        }
        const type = this.enemyTypes.get(activity.target);
        const enemy = type == null ? undefined : d.enemies.get(type);
        if (!enemy) return { label: "Attacking", detail: "", note: null, quiet: false };
        return { label: enemy.huntable ? "Hunting" : "Combat", detail: enemy.name, note: null, quiet: false };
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
    const wanted = this.selection.skill?.toLowerCase();
    const skillId = skills.find((s) => s.name.toLowerCase() === wanted)?.id ?? null;
    const windowMs = this.selection.windowMin * 60_000;

    const loaded = this.entries.filter((e) => e.found && e.stacks);
    const rows: BoardRow[] =
      skillId === null
        ? []
        : rank(
            loaded.map((e) => {
              const xp = e.stacks!.get(skillId) ?? 0;
              const { level, pct } = levelProgress(xp);
              const rate = e.tracker.rate(skillId, windowMs, now);
              const activity =
                e.online === false
                  ? { label: "Offline", detail: "", note: null, quiet: true }
                  : this.activityText(e, currentActivity(e.actions, now), skillId);
              return {
                key: e.key,
                name: e.found!.name,
                online: e.online,
                level,
                pct,
                xp,
                perHour: rate.perHour,
                measuring: rate.measuring,
                activity,
              };
            }),
          );

    const infos = [...this.infos.values()];
    return {
      selection: this.selection,
      skills,
      skillId,
      chips: this.entries.map((e) => ({ key: e.key, name: e.found?.name ?? e.input, lookup: e.lookup })),
      rows,
      waiting: this.entries.filter((e) => e.lookup === "looking" || (e.found && !e.stacks)).length,
      info: combinedInfo(infos),
    };
  }
}

let board: Board | null = null;

export function getBoard(): Board {
  board ??= new Board();
  return board;
}
