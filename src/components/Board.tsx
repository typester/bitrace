import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BoardRow } from "@/data/board";
import type { ActivityText } from "@/data/activity";
import { count, short } from "@/format";
import { cn } from "@/lib/utils";
import { skillColor } from "@/skillColors";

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
  return (
    <span className={cn("min-w-0 truncate text-[14px]", a.quiet ? "font-bold text-faint" : "text-muted-foreground", className)}>
      <b className={cn(!a.quiet && "font-extrabold text-foreground")}>{a.label}</b>
      {a.detail ? ` ${a.detail}` : ""}
      {a.note ? <span className="text-faint"> · {a.note}</span> : null}
    </span>
  );
}

const head = "text-[11.5px] font-black tracking-[0.06em] text-faint uppercase";

export function Board({ rows, skill, windowMin, waiting }: { rows: BoardRow[]; skill: string; windowMin: number; waiting: number }) {
  const color = skillColor(skill);
  return (
    <div className="overflow-hidden rounded-[20px] border-[1.5px] border-border bg-card shadow-[0_3px_0_var(--shade)]">
      <div className={cn("board-grid hidden border-b-[1.5px] border-border px-5 pt-3.5 pb-2.5 sm:grid", head)}>
        <span />
        <span>Player</span>
        <span>Level</span>
        <span className="text-right">XP</span>
        <span className="text-right">Behind</span>
        <span className="text-right">XP/h</span>
        <span>Now</span>
      </div>
      {rows.map((r, i) => (
        <div key={r.key} className="border-b-[1.5px] border-border last:border-b-0">
          <div className="board-grid hidden px-5 py-3.5 sm:grid">
            <span className="font-black text-muted-foreground tabular-nums">{i + 1}</span>
            <span className="flex min-w-0 items-center gap-2 font-black">
              <Dot online={r.online} />
              <span className="truncate">{r.name}</span>
            </span>
            <span>
              <span className="font-black tabular-nums">{r.level}</span>
              <span className="ml-1.5 text-[13px] font-bold text-muted-foreground tabular-nums">{Math.floor(r.pct * 100)}%</span>
              <Bar pct={r.pct} color={color} className="mt-1.5 max-w-[120px]" />
            </span>
            <span className="text-right font-black tabular-nums">{count(r.xp)}</span>
            <span className="text-right font-bold text-muted-foreground tabular-nums">{r.behind === null ? "—" : short(r.behind)}</span>
            <span className="text-right">
              <Rate row={r} windowMin={windowMin} />
            </span>
            <Activity a={r.activity} />
          </div>

          <div className="flex flex-col gap-2 px-4 py-3.5 sm:hidden">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 font-black">
                <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                <Dot online={r.online} />
                <span className="truncate">{r.name}</span>
              </span>
              <Rate row={r} windowMin={windowMin} suffix="/h" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-black tabular-nums">{r.level}</span>
              <Bar pct={r.pct} color={color} className="flex-1" />
              <span className="text-[13px] font-bold text-muted-foreground tabular-nums">{Math.floor(r.pct * 100)}%</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-[14px]">
              <span className="shrink-0 font-black tabular-nums">
                {short(r.xp)}
                <span className="font-bold text-muted-foreground"> · {r.behind === null ? "—" : `${short(r.behind)} behind`}</span>
              </span>
              <Activity a={r.activity} className="text-right" />
            </div>
          </div>
        </div>
      ))}
      {Array.from({ length: waiting }, (_, i) => (
        <div key={`wait-${i}`} className="flex items-center gap-4 border-b-[1.5px] border-border px-5 py-4 last:border-b-0">
          <span className="h-3.5 w-24 animate-pulse rounded-full bg-foreground/10" />
          <span className="h-3.5 w-16 animate-pulse rounded-full bg-foreground/10" />
          <span className="h-3.5 w-32 animate-pulse rounded-full bg-foreground/10" />
        </div>
      ))}
    </div>
  );
}
