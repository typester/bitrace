import { describe, expect, it } from "vitest";
import {
  addBoard,
  addPlayerTo,
  allPlayers,
  cleanBoards,
  cleanPlayers,
  MAX_PLAYERS,
  parseSearch,
  removeBoard,
  removePlayerFrom,
  searchOf,
  setBoardSkill,
  TOTAL_LEVEL,
  TOTAL_XP,
  type Selection,
} from "@/url";
import { savedSelection } from "@/settings";

const race: Selection = {
  boards: [
    { skill: "Hunting", players: ["typester", "Kaplosion", "Ques"] },
    { skill: TOTAL_XP, players: ["Kaplosion", "Ques"] },
  ],
  windowMin: 10,
};

describe("the boards in the address", () => {
  it("reads several boards, Totals among them, and a window", () => {
    expect(parseSearch("?b=Hunting:typester,Kaplosion,Ques&b=total-xp:Kaplosion,Ques&window=30")).toEqual({
      ...race,
      windowMin: 30,
    });
    expect(parseSearch("?b=total-level:typester")?.boards).toEqual([{ skill: TOTAL_LEVEL, players: ["typester"] }]);
    expect(parseSearch("?b=Hexite%20Gathering:")?.boards).toEqual([{ skill: "Hexite Gathering", players: [] }]);
    expect(parseSearch("?b=:typester")?.boards).toEqual([{ skill: null, players: ["typester"] }]);
  });

  it("opens the first form as one board", () => {
    expect(parseSearch("?skill=Hunting&players=typester,Kaplosion,Ques&window=5")).toEqual({
      boards: [{ skill: "Hunting", players: ["typester", "Kaplosion", "Ques"] }],
      windowMin: 5,
    });
  });

  it("takes no address without a board, and falls back to 10 minutes", () => {
    expect(parseSearch("")).toBeNull();
    expect(parseSearch("?window=5")).toBeNull();
    expect(parseSearch("?b=&b=")).toBeNull();
    expect(parseSearch("?b=Hunting:typester&window=7")?.windowMin).toBe(10);
  });

  it("writes them back, leaving out empty boards and the default window", () => {
    expect(searchOf(race)).toBe("?b=Hunting:typester,Kaplosion,Ques&b=total-xp:Kaplosion,Ques");
    expect(parseSearch(searchOf({ ...race, windowMin: 5 }))).toEqual({ ...race, windowMin: 5 });
    expect(searchOf({ boards: [{ skill: null, players: [] }], windowMin: 30 })).toBe("");
    expect(searchOf(addBoard(race))).toBe(searchOf(race));
  });

  it("keeps each valid name once a board, and 30 different players over all boards", () => {
    expect(cleanPlayers([" typester ", "TYPESTER", "", "no space", "Ques", "a;b"])).toEqual(["typester", "Ques"]);
    const many = Array.from({ length: 25 }, (_, i) => `p${i}`);
    const boards = cleanBoards([
      { skill: "Hunting", players: many },
      { skill: "Smithing", players: ["p0", ...Array.from({ length: 10 }, (_, i) => `q${i}`)] },
    ]);
    expect(allPlayers(boards)).toHaveLength(MAX_PLAYERS);
    expect(boards[1].players).toEqual(["p0", "q0", "q1", "q2", "q3", "q4"]);
  });
});

describe("adding and removing", () => {
  it("adds an empty board and removes one, keeping one at least", () => {
    const three = addBoard(race);
    expect(three.boards).toHaveLength(3);
    expect(three.boards[2]).toEqual({ skill: null, players: [] });
    expect(removeBoard(three, 0).boards.map((b) => b.skill)).toEqual([TOTAL_XP, null]);
    expect(removeBoard({ ...race, boards: [race.boards[0]] }, 0).boards).toEqual([{ skill: null, players: [] }]);
  });

  it("sets a board's skill", () => {
    expect(setBoardSkill(race, 1, "Leatherworking").boards[1]).toEqual({ skill: "Leatherworking", players: ["Kaplosion", "Ques"] });
  });

  it("adds a player to one board, once, within the page's 30", () => {
    expect(addPlayerTo(race, 1, "typester")?.boards[1].players).toEqual(["Kaplosion", "Ques", "typester"]);
    expect(addPlayerTo(race, 1, "QUES")).toBeNull();
    expect(addPlayerTo(race, 1, "not a name")).toBeNull();
    const full: Selection = { boards: [{ skill: "Hunting", players: Array.from({ length: 30 }, (_, i) => `p${i}`) }, { skill: null, players: [] }], windowMin: 10 };
    expect(addPlayerTo(full, 1, "newcomer")).toBeNull();
    expect(addPlayerTo(full, 1, "p3")?.boards[1].players).toEqual(["p3"]);
  });

  it("removes a player from one board only", () => {
    const next = removePlayerFrom(race, 0, "kaplosion");
    expect(next.boards[0].players).toEqual(["typester", "Ques"]);
    expect(next.boards[1].players).toEqual(["Kaplosion", "Ques"]);
  });
});

describe("the boards kept in this browser", () => {
  it("reads the single board kept before there were several", () => {
    expect(savedSelection({ theme: null, windowMin: 30, skill: "Hunting", players: ["typester", "Ques"] })).toEqual({
      boards: [{ skill: "Hunting", players: ["typester", "Ques"] }],
      windowMin: 30,
    });
    expect(savedSelection({ theme: null, windowMin: 10 })).toEqual({ boards: [{ skill: null, players: [] }], windowMin: 10 });
    expect(savedSelection({ theme: null, windowMin: 10, boards: race.boards })).toEqual(race);
  });
});
