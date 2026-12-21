import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getBoard, type PlayerChip } from "@/data/board";
import type { Skill } from "@/data/descs";
import { WINDOWS, type WindowMinutes } from "@/data/rate";
import { cn } from "@/lib/utils";
import { skillColor } from "@/skillColors";
import { MAX_PLAYERS } from "@/url";

const label = "text-[11.5px] font-black tracking-[0.06em] text-faint uppercase";

function SkillPicker({ skills, skill }: { skills: Skill[]; skill: string | null }) {
  const items = skills.map((s) => ({ value: s.name, label: s.name }));
  const value = skills.find((s) => s.name.toLowerCase() === skill?.toLowerCase())?.name ?? null;
  return (
    <div className="flex items-center gap-2.5">
      <span className={label}>Skill</span>
      <Select value={value} items={items} onValueChange={(v) => v && getBoard().setSkill(String(v))}>
        <SelectTrigger className="h-10 min-w-[150px] rounded-full border-[1.5px] border-border bg-soft px-[15px] font-extrabold text-foreground data-[size=default]:h-10">
          {value ? <i className="size-2.5 shrink-0 rounded-full" style={{ background: skillColor(value) }} /> : null}
          <SelectValue placeholder={skills.length ? "Pick a skill" : "Loading…"} />
        </SelectTrigger>
        <SelectContent className="max-h-[60vh] rounded-2xl border-[1.5px] border-border bg-card shadow-[0_4px_0_var(--shade)] ring-0">
          {skills.map((s) => (
            <SelectItem key={s.id} value={s.name} className="rounded-xl font-bold">
              <i className="size-2.5 shrink-0 rounded-full" style={{ background: skillColor(s.name) }} />
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Chip({ chip }: { chip: PlayerChip }) {
  const remove = (
    <button
      type="button"
      aria-label={`Remove ${chip.name}`}
      onClick={() => getBoard().removePlayer(chip.key)}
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

function AddPlayer({ full }: { full: boolean }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const submit = () => {
    const names = text.split(/[\s,]+/).filter(Boolean);
    if (!names.length) return;
    const rejected = names.filter((n) => !getBoard().addPlayer(n));
    setText("");
    setNote(rejected.length ? `Not added: ${rejected.join(", ")}` : null);
  };
  return (
    <div className="flex items-center gap-2">
      <label className="flex h-8 w-[180px] items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-border bg-card px-3">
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

function WindowPicker({ value }: { value: WindowMinutes }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={label}>XP/h over</span>
      <div className="inline-flex rounded-full border-[1.5px] border-border bg-soft p-[3px]">
        {WINDOWS.map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={value === w}
            onClick={() => getBoard().setWindow(w)}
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

export function Controls({
  skills,
  skill,
  chips,
  windowMin,
}: {
  skills: Skill[];
  skill: string | null;
  chips: PlayerChip[];
  windowMin: WindowMinutes;
}) {
  return (
    <div className="flex flex-col gap-3.5 rounded-[20px] border-[1.5px] border-border bg-card p-4 shadow-[0_3px_0_var(--shade)] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:px-5">
      <SkillPicker skills={skills} skill={skill} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <span className={cn(label, "mr-0.5")}>Players</span>
        {chips.map((c) => (
          <Chip key={c.key} chip={c} />
        ))}
        <AddPlayer full={chips.length >= MAX_PLAYERS} />
      </div>
      <WindowPicker value={windowMin} />
    </div>
  );
}
