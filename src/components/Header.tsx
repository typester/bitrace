import { MoonIcon, SunIcon } from "lucide-react";
import { LayoutPicker, WindowPicker } from "@/components/Controls";
import type { WindowMinutes } from "@/data/rate";
import type { FeedInfo } from "@/relay/feed";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useTheme } from "@/theme";

function Flag({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M6.5 21V3.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <path fill="#ffd34d" d="M7.3 4c2.3-1.1 4.1.8 6.4 0s3.4-1.1 3.4-1.1v7.6s-1.1.8-3.4 1.1-4.1-1.1-6.4 0z" />
    </svg>
  );
}

const LIVE_TEXT: Record<FeedInfo["status"], string> = {
  live: "Live",
  connecting: "Connecting",
  reconnecting: "Reconnecting",
  offline: "Offline",
};

function LiveBadge({ info }: { info: FeedInfo }) {
  const tone = {
    live: "bg-ok-soft text-ok",
    connecting: "bg-soft text-muted-foreground",
    reconnecting: "bg-warn-soft text-warn",
    offline: "bg-bad-soft text-bad",
  }[info.status];
  const dot = { live: "bg-ok", connecting: "bg-faint", reconnecting: "bg-warn", offline: "bg-bad" }[info.status];
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            className={cn("flex h-8 items-center gap-[7px] rounded-full px-3 text-[12.5px] font-extrabold sm:px-[13px]", tone)}
            aria-label={LIVE_TEXT[info.status]}
          />
        }
      >
        <i className={cn("size-2 rounded-full", dot)} />
        <span>{LIVE_TEXT[info.status]}</span>
      </TooltipTrigger>
      <TooltipContent>{info.relay}</TooltipContent>
    </Tooltip>
  );
}

// The icon shows the colours in use; the label says what a click does.
function ThemeButton() {
  const [theme, toggle] = useTheme();
  const label = theme === "dark" ? "Switch to light" : "Switch to dark";
  const Icon = theme === "dark" ? MoonIcon : SunIcon;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            onClick={toggle}
            className="grid size-9 place-items-center rounded-xl border-[1.5px] border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
          />
        }
      >
        <Icon className="size-[17px]" strokeWidth={2.2} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function Header({ info, windowMin, several }: { info: FeedInfo; windowMin: WindowMinutes; several: boolean }) {
  return (
    <header className="sticky top-0 z-10 border-b-[1.5px] border-border bg-background">
      <div className="mx-auto flex h-[60px] max-w-[1240px] items-center justify-between px-4 sm:h-[66px] sm:px-7">
        <div className="flex items-center gap-3">
          <div className="grid size-[38px] place-items-center rounded-[13px] bg-primary">
            <Flag className="size-[22px]" />
          </div>
          <div>
            <div className="text-[17px] leading-tight font-black">BitRace</div>
            <div className="text-[12.5px] font-bold text-muted-foreground">XP an hour over the last {windowMin} min</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <WindowPicker value={windowMin} className="mr-2 hidden sm:flex" />
          {several ? <LayoutPicker className="mr-2 hidden min-[880px]:inline-flex" /> : null}
          <LiveBadge info={info} />
          <ThemeButton />
        </div>
      </div>
    </header>
  );
}
