import { describe, expect, it } from "vitest";
import { cleanPlayers, MAX_PLAYERS, parseSearch, searchOf } from "@/url";

describe("the selection in the address", () => {
  it("reads a skill, players and a window", () => {
    expect(parseSearch("?skill=Hunting&players=typester,Kaplosion,Ques&window=30")).toEqual({
      skill: "Hunting",
      players: ["typester", "Kaplosion", "Ques"],
      windowMin: 30,
    });
  });

  it("falls back to 10 minutes and takes no address without a skill or players", () => {
    expect(parseSearch("?skill=Hunting&window=7")?.windowMin).toBe(10);
    expect(parseSearch("")).toBeNull();
    expect(parseSearch("?window=5")).toBeNull();
  });

  it("writes it back, leaving out the default window", () => {
    const sel = { skill: "Hunting", players: ["typester", "Kaplosion"], windowMin: 10 as const };
    expect(searchOf(sel)).toBe("?skill=Hunting&players=typester,Kaplosion");
    expect(parseSearch(searchOf({ ...sel, windowMin: 5 }))).toEqual({ ...sel, windowMin: 5 });
    expect(searchOf({ skill: null, players: [], windowMin: 10 })).toBe("");
  });

  it("keeps each valid name once", () => {
    expect(cleanPlayers([" typester ", "TYPESTER", "", "no space", "Ques", "a;b"])).toEqual(["typester", "Ques"]);
    expect(cleanPlayers(Array.from({ length: 40 }, (_, i) => `p${i}`))).toHaveLength(MAX_PLAYERS);
  });
});
