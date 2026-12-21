import { decode, encode } from "@msgpack/msgpack";
import { describe, expect, it } from "vitest";
import { readSettings, savedSelection } from "@/settings";
import {
  addBoard,
  addPlayerTo,
  allPlayers,
  cleanBoards,
  cleanPlayers,
  decodeSelection,
  encodeSelection,
  MAX_BOARDS,
  MAX_PLAYERS,
  removeBoard,
  removePlayerFrom,
  searchOf,
  selectionOf,
  setBoardSkill,
  TOTAL_LEVEL,
  TOTAL_XP,
  type Selection,
} from "@/url";

const HUNTING = 9;
const LEATHERWORKING = 8;

// Three boards of the same three players; its token was written by Python's msgpack on 2026-12-21.
const race: Selection = {
  boards: [
    { skill: HUNTING, players: ["typester", "Kaplosion", "Ques"] },
    { skill: LEATHERWORKING, players: ["Kaplosion", "Ques", "typester"] },
    { skill: TOTAL_XP, players: ["Kaplosion", "typester", "Ques"] },
  ],
  windowMin: 10,
};
const RACE_TOKEN = "g6F2AaFwk6h0eXBlc3RlcqlLYXBsb3Npb26kUXVlc6Fik5IJkwABApIIkwECAJL_kwEAAg";

const tokenOf = (map: unknown) =>
  btoa(String.fromCharCode(...encode(map))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const mapOf = (token: string) =>
  decode(Uint8Array.from(atob(token.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))) as Record<string, unknown>;

describe("the token in the address", () => {
  it("writes the same bytes as another msgpack writer, and reads them back", () => {
    expect(encodeSelection(race)).toBe(RACE_TOKEN);
    expect(decodeSelection(RACE_TOKEN)).toEqual(race);
    expect(searchOf(race)).toBe(`?s=${RACE_TOKEN}`);
    expect(selectionOf(`?s=${RACE_TOKEN}`)).toEqual(race);
  });

  it("names each player once over every board, and boards point at them", () => {
    expect(mapOf(RACE_TOKEN)).toEqual({
      v: 1,
      p: ["typester", "Kaplosion", "Ques"],
      b: [
        [HUNTING, [0, 1, 2]],
        [LEATHERWORKING, [1, 2, 0]],
        [TOTAL_XP, [1, 0, 2]],
      ],
    });
  });

  it("keeps the window only when it isn't the default", () => {
    expect(mapOf(encodeSelection(race))).not.toHaveProperty("w");
    const slow = { ...race, windowMin: 30 as const };
    expect(mapOf(encodeSelection(slow)).w).toBe(30);
    expect(decodeSelection(encodeSelection(slow))).toEqual(slow);
    expect(decodeSelection(tokenOf({ v: 1, p: ["a"], b: [[HUNTING, [0]]], w: 7 }))?.windowMin).toBe(10);
  });

  it("keeps Total level and a board with no skill picked yet", () => {
    const sel: Selection = {
      boards: [
        { skill: TOTAL_LEVEL, players: ["typester"] },
        { skill: null, players: ["Ques"] },
      ],
      windowMin: 5,
    };
    expect(decodeSelection(encodeSelection(sel))).toEqual(sel);
  });

  it("leaves out empty boards, and writes nothing when every board is empty", () => {
    expect(encodeSelection(addBoard(race)!)).toBe(RACE_TOKEN);
    expect(encodeSelection({ boards: [{ skill: null, players: [] }], windowMin: 30 })).toBe("");
    expect(searchOf({ boards: [{ skill: null, players: [] }], windowMin: 10 })).toBe("");
  });

  it("skips keys it does not know", () => {
    expect(decodeSelection(tokenOf({ v: 1, p: ["typester"], b: [[HUNTING, [0]]], x: "later", y: [1, 2] }))).toEqual({
      boards: [{ skill: HUNTING, players: ["typester"] }],
      windowMin: 10,
    });
  });

  it("reads nothing from a token it can't read", () => {
    expect(decodeSelection("")).toBeNull();
    expect(decodeSelection("not base64!")).toBeNull();
    expect(decodeSelection("AAAA")).toBeNull();
    expect(decodeSelection(tokenOf([1, 2, 3]))).toBeNull();
    expect(decodeSelection(tokenOf({ v: 2, p: ["typester"], b: [[HUNTING, [0]]] }))).toBeNull();
    expect(decodeSelection(tokenOf({ v: 1, p: "typester", b: [] }))).toBeNull();
    expect(decodeSelection(tokenOf({ v: 1, p: [], b: [[HUNTING, []]] }))).toEqual({
      boards: [{ skill: HUNTING, players: [] }],
      windowMin: 10,
    });
    expect(decodeSelection(tokenOf({ v: 1, p: [], b: [] }))).toBeNull();
    expect(selectionOf("")).toBeNull();
    expect(selectionOf("?b=Hunting:typester")).toBeNull();
  });

  it("drops what doesn't fit inside a token: bad names, indexes and skills", () => {
    expect(
      decodeSelection(tokenOf({ v: 1, p: ["typester", 5, "not a name", "Ques"], b: [[HUNTING, [0, 1, 2, 3, 9, -1, 0.5]], ["Hunting", [3]]] })),
    ).toEqual({
      boards: [
        { skill: HUNTING, players: ["typester", "Ques"] },
        { skill: null, players: ["Ques"] },
      ],
      windowMin: 10,
    });
  });

  it("stays well under the address bar's and chat's limits at the page's own limits", () => {
    const names = Array.from({ length: MAX_PLAYERS }, (_, i) => `N${String(i).padStart(31, "0")}`);
    const full: Selection = {
      boards: Array.from({ length: MAX_BOARDS }, (_, i) => ({ skill: (i % 18) + 2, players: names })),
      windowMin: 30,
    };
    const search = searchOf(full);
    expect(search.length).toBeLessThan(2000);
    expect(decodeSelection(search.slice(3))).toEqual(full);
  });
});

describe("cleaning", () => {
  it("keeps each valid name once a board, 30 different players and 12 boards over the page", () => {
    expect(cleanPlayers([" typester ", "TYPESTER", "", "no space", "Ques", "a;b"])).toEqual(["typester", "Ques"]);
    const many = Array.from({ length: 25 }, (_, i) => `p${i}`);
    const boards = cleanBoards([
      { skill: HUNTING, players: many },
      { skill: 6, players: ["p0", ...Array.from({ length: 10 }, (_, i) => `q${i}`)] },
    ]);
    expect(allPlayers(boards)).toHaveLength(MAX_PLAYERS);
    expect(boards[1].players).toEqual(["p0", "q0", "q1", "q2", "q3", "q4"]);
    expect(cleanBoards(Array.from({ length: 20 }, () => ({ skill: HUNTING, players: [] })))).toHaveLength(MAX_BOARDS);
  });
});

describe("adding and removing", () => {
  it("adds an empty board up to 12 and removes one, keeping one at least", () => {
    const four = addBoard(race)!;
    expect(four.boards).toHaveLength(4);
    expect(four.boards[3]).toEqual({ skill: null, players: [] });
    expect(removeBoard(four, 0).boards.map((b) => b.skill)).toEqual([LEATHERWORKING, TOTAL_XP, null]);
    expect(removeBoard({ ...race, boards: [race.boards[0]] }, 0).boards).toEqual([{ skill: null, players: [] }]);
    let sel: Selection | null = race;
    while (sel && sel.boards.length < MAX_BOARDS) sel = addBoard(sel);
    expect(sel?.boards).toHaveLength(MAX_BOARDS);
    expect(addBoard(sel!)).toBeNull();
  });

  it("sets a board's skill", () => {
    expect(setBoardSkill(race, 2, TOTAL_LEVEL).boards[2]).toEqual({ skill: TOTAL_LEVEL, players: ["Kaplosion", "typester", "Ques"] });
  });

  it("adds a player to one board, once, within the page's 30", () => {
    const two: Selection = { boards: [race.boards[0], { skill: TOTAL_XP, players: ["Kaplosion", "Ques"] }], windowMin: 10 };
    expect(addPlayerTo(two, 1, "typester")?.boards[1].players).toEqual(["Kaplosion", "Ques", "typester"]);
    expect(addPlayerTo(two, 1, "QUES")).toBeNull();
    expect(addPlayerTo(two, 1, "not a name")).toBeNull();
    const full: Selection = {
      boards: [{ skill: HUNTING, players: Array.from({ length: 30 }, (_, i) => `p${i}`) }, { skill: null, players: [] }],
      windowMin: 10,
    };
    expect(addPlayerTo(full, 1, "newcomer")).toBeNull();
    expect(addPlayerTo(full, 1, "p3")?.boards[1].players).toEqual(["p3"]);
  });

  it("removes a player from one board only", () => {
    const next = removePlayerFrom(race, 0, "kaplosion");
    expect(next.boards[0].players).toEqual(["typester", "Ques"]);
    expect(next.boards[1].players).toEqual(["Kaplosion", "Ques", "typester"]);
  });
});

describe("the boards kept in this browser", () => {
  it("reads them from the same token, and starts empty without one", () => {
    expect(savedSelection({ selection: RACE_TOKEN })).toEqual(race);
    expect(savedSelection({})).toEqual({ boards: [{ skill: null, players: [] }], windowMin: 10 });
    expect(savedSelection({ selection: "broken!" })).toEqual({ boards: [{ skill: null, players: [] }], windowMin: 10 });
  });

  it("keeps the boards' layout, side by side unless wide was chosen", () => {
    expect(readSettings({ theme: "dark", layout: "wide", selection: RACE_TOKEN })).toEqual({
      theme: "dark",
      layout: "wide",
      selection: RACE_TOKEN,
    });
    expect(readSettings({ theme: "light" }).layout).toBe("side");
    expect(readSettings({ layout: "grid" }).layout).toBe("side");
    expect(readSettings(null)).toEqual({ theme: null, layout: "side" });
  });
});
