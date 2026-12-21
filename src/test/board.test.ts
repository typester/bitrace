import { describe, expect, it } from "vitest";
import { combinedInfo, rank } from "@/data/board";

describe("the ranking", () => {
  it("puts the most XP first, each with the XP to the one above", () => {
    // Hunting XP read from the relays at 04:41 on 2026-12-21.
    const rows = rank([
      { key: "typester", name: "typester", xp: 41_492_512 },
      { key: "kaplosion", name: "Kaplosion", xp: 46_374_525 },
      { key: "ques", name: "Ques", xp: 46_022_826 },
    ]);
    expect(rows.map((r) => [r.name, r.behind])).toEqual([
      ["Kaplosion", null],
      ["Ques", 351_699],
      ["typester", 4_530_314],
    ]);
  });

  it("orders ties by name", () => {
    expect(rank([{ key: "b", name: "b", xp: 5 }, { key: "a", name: "a", xp: 5 }]).map((r) => r.name)).toEqual(["a", "b"]);
  });

  it("shows the worst of the feeds' states", () => {
    const live = { status: "live" as const, relay: "relay.bitcraftsync.app" };
    const down = { status: "reconnecting" as const, relay: "relay.bitjita.com" };
    expect(combinedInfo([live, down, live])).toEqual(down);
    expect(combinedInfo([live]).status).toBe("live");
    expect(combinedInfo([]).status).toBe("live");
  });
});
