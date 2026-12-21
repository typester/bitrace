import { Plus } from "lucide-react";
import { BoardCard, WideBoard } from "@/components/Board";
import { WindowPicker } from "@/components/Controls";
import { Header } from "@/components/Header";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getRace } from "@/data/board";
import { useRace } from "@/data/useBoard";
import { useSettings } from "@/settings";
import { MAX_BOARDS, MAX_PLAYERS } from "@/url";

export function App() {
  const snap = useRace();
  const { layout } = useSettings();
  const { selection } = snap;
  const full = snap.players >= MAX_PLAYERS;
  const several = snap.boards.length > 1;

  return (
    <TooltipProvider>
      <Header info={snap.info} windowMin={selection.windowMin} several={several} />
      <main className="mx-auto flex max-w-[1240px] flex-col gap-4 px-4 pt-5 pb-7 sm:px-7 sm:pt-7">
        <WindowPicker value={selection.windowMin} className="sm:hidden" />
        {snap.info.status === "offline" ? (
          <p className="-mt-1 px-1 text-[13px] font-extrabold text-bad">The relays aren't answering. Trying again…</p>
        ) : null}

        {several && layout === "side" ? (
          <div className="boards">
            {snap.boards.map((b, i) => (
              <BoardCard key={b.id} index={i} view={b} skills={snap.skills} full={full} windowMin={selection.windowMin} />
            ))}
          </div>
        ) : (
          snap.boards.map((b, i) => (
            <WideBoard
              key={b.id}
              index={i}
              view={b}
              skills={snap.skills}
              full={full}
              windowMin={selection.windowMin}
              removable={several}
            />
          ))
        )}

        {snap.boards.length < MAX_BOARDS ? (
          <button
            type="button"
            onClick={() => getRace().addBoard()}
            className="flex h-14 items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-border font-extrabold text-muted-foreground transition-colors hover:border-faint hover:text-foreground"
          >
            <Plus className="size-4" strokeWidth={2.6} />
            Add a board
          </button>
        ) : null}

        <p className="px-1 text-[12.5px] font-bold text-faint">
          Behind: what each trails the player above by, in XP (in levels on a Total level board). XP/h: what each gained in
          the last {selection.windowMin} minutes while this page was open (* while it has been open less than that). Totals
          count every skill but Hexite Gathering, as bitjita's leaderboard does.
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
