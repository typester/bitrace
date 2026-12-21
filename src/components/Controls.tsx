import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getRace, type PlayerChip } from "@/data/board";
import type { Skill } from "@/data/descs";
import { WINDOWS, type WindowMinutes } from "@/data/rate";
import { cn } from "@/lib/utils";
import { skillColor } from "@/skillColors";
import { MAX_PLAYERS, TOTAL_LEVEL, TOTAL_XP } from "@/url";

export const label = "text-[11.5px] font-black tracking-[0.06em] text-faint uppercase";

const TOTALS = [
  { value: String(TOTAL_XP), label: "Total XP" },
  { value: String(TOTAL_LEVEL), label: "Total level" },
];

function Swatch({ color }: { color: string }) {
  return <i className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export function SkillPicker({
  index,
  skills,
  skill,
  showLabel = false,
}: {
  index: number;
  skills: Skill[];
  skill: number | null;
  showLabel?: boolean;
}) {
  // Base UI's Select keys its items by string: the ids go through it as text.
  const items = [...TOTALS, ...skills.map((s) => ({ value: String(s.id), label: s.name }))];
  const value = skill === null ? null : (items.find((i) => i.value === String(skill))?.value ?? null);
  const title = items.find((i) => i.value === value)?.label ?? null;
  return (
    <div className="flex items-center gap-2.5">
      {showLabel ? <span className={label}>Skill</span> : null}
      <Select value={value} items={items} onValueChange={(v) => v && getRace().setSkill(index, Number(v))}>
        <SelectTrigger className="h-10 min-w-[150px] rounded-full border-[1.5px] border-border bg-soft px-[15px] font-extrabold text-foreground data-[size=default]:h-10">
          {title ? <Swatch color={skillColor(title)} /> : null}
          <SelectValue placeholder={skills.length ? "Pick a skill" : "Loading…"} />
        </SelectTrigger>
        <SelectContent className="max-h-[60vh] rounded-2xl border-[1.5px] border-border bg-card shadow-[0_4px_0_var(--shade)] ring-0">
          {TOTALS.map((t) => (
            <SelectItem key={t.value} value={t.value} className="rounded-xl font-bold">
              <Swatch color={skillColor(t.label)} />
              {t.label}
            </SelectItem>
          ))}
          <SelectSeparator />
          {skills.map((s) => (
            <SelectItem key={s.id} value={String(s.id)} className="rounded-xl font-bold">
              <Swatch color={skillColor(s.name)} />
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Chip({ index, chip }: { index: number; chip: PlayerChip }) {
  const remove = (
    <button
      type="button"
      aria-label={`Remove ${chip.name}`}
      onClick={() => getRace().removePlayer(index, chip.key)}
      className="grid size-[18px] place-items-center rounded-full opacity-60 transition-opacity hover:opacity-100"
    >
      <X className="size-3" strokeWidth={3} />
    </button>
  );
  const tone =
    chip.lookup === "missing" || chip.lookup === "failed"
      ? "bg-bad-soft text-bad"
      : chip.lookup === "looking"
        ? "bg-soft text-muted-foreground"
        : "bg-accent text-accent-foreground";
  const body = (
    <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-full pr-2 pl-3 text-[13.5px] font-extrabold", tone)}>
      {chip.name}
      {remove}
    </span>
  );
  if (chip.lookup !== "missing" && chip.lookup !== "failed") return body;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>{body}</TooltipTrigger>
      <TooltipContent>{chip.lookup === "missing" ? `No player named ${chip.name}` : "Lookup failed, trying again"}</TooltipContent>
    </Tooltip>
  );
}

function AddPlayer({ index, full, compact }: { index: number; full: boolean; compact: boolean }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const submit = () => {
    const names = text.split(/[\s,]+/).filter(Boolean);
    if (!names.length) return;
    const rejected = names.filter((n) => !getRace().addPlayer(index, n));
    setText("");
    setNote(rejected.length ? `Not added: ${rejected.join(", ")}` : null);
  };
  return (
    <div className="flex items-center gap-2">
      <label
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-border bg-card px-3",
          compact ? "w-[150px]" : "w-[180px]",
        )}
      >
        <Plus className="size-3.5 shrink-0 text-faint" strokeWidth={2.6} />
        <input
          value={text}
          disabled={full}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              submit();
            }
          }}
          onBlur={submit}
          placeholder={full ? `${MAX_PLAYERS} players at most` : "Add a player…"}
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="done"
          className="min-w-0 flex-1 bg-transparent text-[13.5px] font-extrabold text-foreground outline-none placeholder:font-bold placeholder:text-faint"
        />
      </label>
      {note ? <span className="text-[12.5px] font-bold text-faint">{note}</span> : null}
    </div>
  );
}

/** A board's players: the chips and the field to add one. */
export function Players({
  index,
  chips,
  full,
  compact = false,
}: {
  index: number;
  chips: PlayerChip[];
  full: boolean;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {compact ? null : <span className={cn(label, "mr-0.5")}>Players</span>}
      {chips.map((c) => (
        <Chip key={c.key} index={index} chip={c} />
      ))}
      <AddPlayer index={index} full={full} compact={compact} />
    </div>
  );
}

export function RemoveBoard({ index, title }: { index: number; title: string | null }) {
  const text = title ? `Remove the ${title} board` : "Remove this board";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={text}
            onClick={() => getRace().removeBoard(index)}
            className="grid size-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-soft hover:text-foreground"
          />
        }
      >
        <X className="size-4" strokeWidth={2.6} />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

export function WindowPicker({ value, className }: { value: WindowMinutes; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className={label}>XP/h over</span>
      <div className="inline-flex rounded-full border-[1.5px] border-border bg-soft p-[3px]">
        {WINDOWS.map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={value === w}
            onClick={() => getRace().setWindow(w)}
            className={cn(
              "h-[28px] rounded-full px-3 text-[13px] font-extrabold transition-colors",
              value === w ? "bg-card text-foreground shadow-[0_1.5px_0_var(--shade)]" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {w} min
          </button>
        ))}
      </div>
    </div>
  );
}
