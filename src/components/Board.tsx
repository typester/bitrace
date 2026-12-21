import type { ReactNode } from "react";
import { Players, RemoveBoard, SkillPicker } from "@/components/Controls";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ActivityText } from "@/data/activity";
import type { BoardKind, BoardRow, BoardView } from "@/data/board";
import type { Skill } from "@/data/descs";
import { count, short } from "@/format";
import { cn } from "@/lib/utils";
import { skillColor } from "@/skillColors";

const card = "overflow-hidden rounded-[20px] border-[1.5px] border-border bg-card shadow-[0_3px_0_var(--shade)]";

function Dot({ online }: { online: boolean | null }) {
  return (
    <i
      className={cn("size-2 shrink-0 rounded-full", online ? "bg-ok" : "bg-faint/60")}
      aria-label={online ? "Online" : online === false ? "Offline" : undefined}
    />
  );
}

function Bar({ pct, color, className }: { pct: number; color: string; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-track", className)}>
      <i className="block h-full rounded-full" style={{ width: `${Math.round(pct * 100)}%`, background: color }} />
    </div>
  );
}

function Rate({ row, windowMin, suffix = "" }: { row: BoardRow; windowMin: number; suffix?: string }) {
  if (row.perHour === null) {
    return (
      <Tooltip>
        <TooltipTrigger render={<span className="font-bold text-faint" />}>…</TooltipTrigger>
        <TooltipContent>Measuring: XP an hour shows after a minute</TooltipContent>
      </Tooltip>
    );
  }
  const text = `${short(row.perHour)}${suffix}`;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className={cn("tabular-nums", row.perHour > 0 ? "font-black" : "font-bold text-muted-foreground")} />}>
        {text}
        {row.measuring ? <span className="ml-0.5 text-faint">*</span> : null}
      </TooltipTrigger>
      <TooltipContent>
        {row.measuring ? "Measuring: counted over the time this page has been open" : `Gained in the last ${windowMin} minutes, as an hourly rate`}
      </TooltipContent>
    </Tooltip>
  );
}

function Activity({ a, className }: { a: ActivityText | null; className?: string }) {
  if (!a) return <span className={className} />;
  const full = a.detail ? `${a.label} ${a.detail}` : a.label;
  return (
    <span title={full} className={cn("min-w-0 truncate text-[14px]", a.quiet ? "font-bold text-faint" : "text-muted-foreground", className)}>
      <b className={cn(!a.quiet && "font-extrabold text-foreground")}>{a.label}</b>
      {a.detail ? ` ${a.detail}` : ""}
    </span>
  );
}

function behindText(row: BoardRow, kind: BoardKind, long: boolean): string {
  if (row.behind === null) return "—";
  const amount = kind === "total-level" ? `${count(row.behind)} lv` : short(row.behind);
  return long ? `${amount} behind` : amount;
}

const head = "text-[11.5px] font-black tracking-[0.06em] text-faint uppercase";

/** One board alone: a row a player across the page's width. */
function WideRows({ view, kind, windowMin }: { view: BoardView; kind: BoardKind; windowMin: number }) {
  const color = skillColor(view.title ?? "");
  const total = kind !== "skill";
  return (
    <>
      <div className={cn("board-grid border-b-[1.5px] border-border px-5 pt-3.5 pb-2.5", head)}>
        <span />
        <span>Player</span>
        <span>{total ? "Total level" : "Level"}</span>
        <span className="text-right">{total ? "Total XP" : "XP"}</span>
        <span className="text-right">Behind</span>
        <span className="text-right">XP/h</span>
        <span>Now</span>
      </div>
      {view.rows.map((r, i) => (
        <div key={r.key} className="board-grid border-b-[1.5px] border-border px-5 py-3.5 last:border-b-0">
          <span className="font-black text-muted-foreground tabular-nums">{i + 1}</span>
          <span className="flex min-w-0 items-center gap-2 font-black">
            <Dot online={r.online} />
            <span className="truncate">{r.name}</span>
          </span>
          <span>
            <span className="font-black tabular-nums">{r.level}</span>
            {r.pct !== null ? (
              <>
                <span className="ml-1.5 text-[13px] font-bold text-muted-foreground tabular-nums">{Math.floor(r.pct * 100)}%</span>
                <Bar pct={r.pct} color={color} className="mt-1.5 max-w-[120px]" />
              </>
            ) : null}
          </span>
          <span className="text-right font-black tabular-nums">{count(r.xp)}</span>
          <span className="text-right font-bold text-muted-foreground tabular-nums">{behindText(r, kind, false)}</span>
          <span className="text-right">
            <Rate row={r} windowMin={windowMin} />
          </span>
          <Activity a={r.activity} />
        </div>
      ))}
    </>
  );
}

/** A board on a phone or beside others: three lines a player. */
function CompactRows({ view, kind, windowMin }: { view: BoardView; kind: BoardKind; windowMin: number }) {
  const color = skillColor(view.title ?? "");
  return (
    <>
      {view.rows.map((r, i) => (
        <div key={r.key} className="flex flex-col gap-2 border-b-[1.5px] border-border px-4 py-3.5 last:border-b-0">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 font-black">
              <span className="text-muted-foreground tabular-nums">{i + 1}</span>
              <Dot online={r.online} />
              <span className="truncate">{r.name}</span>
            </span>
            <Rate row={r} windowMin={windowMin} suffix="/h" />
          </div>
          {r.pct !== null ? (
            <div className="flex items-center gap-2.5">
              <span className="font-black tabular-nums">{r.level}</span>
              <Bar pct={r.pct} color={color} className="flex-1" />
              <span className="text-[13px] font-bold text-muted-foreground tabular-nums">{Math.floor(r.pct * 100)}%</span>
            </div>
          ) : (
            <div className="text-[13.5px] font-bold text-muted-foreground">
              Total level <span className="font-black text-foreground tabular-nums">{count(r.level)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 text-[14px]">
            <span className="shrink-0 font-black tabular-nums">
              {short(r.xp)}
              <span className="font-bold text-muted-foreground"> · {behindText(r, kind, true)}</span>
            </span>
            <Activity a={r.activity} className="text-right" />
          </div>
        </div>
      ))}
    </>
  );
}

function Waiting({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={`wait-${i}`} className="flex items-center gap-4 border-b-[1.5px] border-border px-5 py-4 last:border-b-0">
          <span className="h-3.5 w-24 animate-pulse rounded-full bg-foreground/10" />
          <span className="h-3.5 w-16 animate-pulse rounded-full bg-foreground/10" />
          <span className="h-3.5 w-28 animate-pulse rounded-full bg-foreground/10" />
        </div>
      ))}
    </>
  );
}

export function Empty({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-[20px] border-[1.5px] border-dashed border-border px-5 py-10 text-center font-extrabold text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** What a board without rows says, or null when it has rows to show. */
function emptyText(view: BoardView, skills: Skill[]): string | null {
  if (!view.chips.length) return "Add players by their character names to race them.";
  if (view.kind === null) return skills.length ? "Pick a skill to rank the players by." : "Loading the skills…";
  if (!view.rows.length && !view.waiting) return "No player to show.";
  return null;
}

function Missing({ names, className }: { names: string[]; className?: string }) {
  if (!names.length) return null;
  return <p className={cn("text-[13px] font-extrabold text-bad", className)}>No player named {names.join(", ")}.</p>;
}

/** The page's only board: its controls, then the wide table (three lines a player on phones). */
export function SingleBoard({ view, skills, full, windowMin }: { view: BoardView; skills: Skill[]; full: boolean; windowMin: number }) {
  const empty = emptyText(view, skills);
  return (
    <>
      <div className="flex flex-col gap-3.5 rounded-[20px] border-[1.5px] border-border bg-card p-4 shadow-[0_3px_0_var(--shade)] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:px-5">
        <SkillPicker index={0} skills={skills} skill={view.skill} showLabel />
        <Players index={0} chips={view.chips} full={full} />
      </div>
      <Missing names={view.missing} className="-mt-1 px-1" />
      {empty !== null || view.kind === null ? (
        <Empty>{empty}</Empty>
      ) : (
        <div className={card}>
          <div className="hidden sm:block">
            <WideRows view={view} kind={view.kind} windowMin={windowMin} />
          </div>
          <div className="sm:hidden">
            <CompactRows view={view} kind={view.kind} windowMin={windowMin} />
          </div>
          <Waiting n={view.waiting} />
        </div>
      )}
    </>
  );
}

/** A board beside others: its skill, players and rows in one card. */
export function BoardCard({
  index,
  view,
  skills,
  full,
  windowMin,
}: {
  index: number;
  view: BoardView;
  skills: Skill[];
  full: boolean;
  windowMin: number;
}) {
  const empty = emptyText(view, skills);
  return (
    <div className={card}>
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
        <SkillPicker index={index} skills={skills} skill={view.skill} />
        <RemoveBoard index={index} title={view.title} />
      </div>
      <div className="border-b-[1.5px] border-border px-4 pb-3">
        <Players index={index} chips={view.chips} full={full} compact />
        <Missing names={view.missing} className="mt-2" />
      </div>
      {empty !== null || view.kind === null ? (
        <p className="px-5 py-8 text-center text-[14px] font-extrabold text-muted-foreground">{empty}</p>
      ) : (
        <>
          <CompactRows view={view} kind={view.kind} windowMin={windowMin} />
          <Waiting n={view.waiting} />
        </>
      )}
    </div>
  );
}
