import { Board } from "@/components/Board";
import { Controls } from "@/components/Controls";
import { Header } from "@/components/Header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useBoard } from "@/data/useBoard";
import type { ReactNode } from "react";

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[20px] border-[1.5px] border-dashed border-border px-5 py-10 text-center font-extrabold text-muted-foreground">
      {children}
    </div>
  );
}

export function App() {
  const snap = useBoard();
  const { selection } = snap;
  const skill = snap.skills.find((s) => s.id === snap.skillId)?.name ?? null;
  const missing = snap.chips.filter((c) => c.lookup === "missing").map((c) => c.name);

  return (
    <TooltipProvider>
      <Header info={snap.info} windowMin={selection.windowMin} />
      <main className="mx-auto flex max-w-[1100px] flex-col gap-4 px-4 pt-5 pb-7 sm:px-7 sm:pt-7">
        <Controls skills={snap.skills} skill={selection.skill} chips={snap.chips} windowMin={selection.windowMin} />
        {missing.length ? (
          <p className="-mt-1 px-1 text-[13px] font-extrabold text-bad">No player named {missing.join(", ")}.</p>
        ) : null}
        {snap.info.status === "offline" ? (
          <p className="-mt-1 px-1 text-[13px] font-extrabold text-bad">The relays aren't answering. Trying again…</p>
        ) : null}

        {!snap.chips.length ? (
          <Empty>Add players by their character names to race them.</Empty>
        ) : skill === null ? (
          <Empty>{snap.skills.length ? "Pick a skill to rank the players by." : "Loading the skills…"}</Empty>
        ) : snap.rows.length || snap.waiting ? (
          <Board rows={snap.rows} skill={skill} windowMin={selection.windowMin} waiting={snap.waiting} />
        ) : (
          <Empty>No player to show.</Empty>
        )}

        <p className="px-1 text-[12.5px] font-bold text-faint">
          Behind: XP to the player above. XP/h: what each gained in the last {selection.windowMin} minutes while this page
          was open (* while it has been open less than that).
        </p>

        <footer className="mt-2 flex flex-col gap-1 border-t-[1.5px] border-border pt-[18px] text-xs font-bold text-faint sm:flex-row sm:justify-between sm:gap-5">
          <div className="flex flex-col gap-1">
            <span>Made by typester.</span>
            <span>Live from the community relays (bitcraftsync, bitjita).</span>
          </div>
          <span className="sm:text-right">
            A fan-made page for BitCraft Online, not affiliated with Clockwork Labs.{" "}
            <a
              href="https://github.com/typester/bitrace"
              target="_blank"
              rel="noreferrer"
              className="text-primary underline-offset-2 hover:underline"
            >
              Source on GitHub
            </a>
            .
          </span>
        </footer>
      </main>
    </TooltipProvider>
  );
}
