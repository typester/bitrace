import { useSyncExternalStore } from "react";
import { getRace, type Snapshot } from "./board";

export function useRace(): Snapshot {
  const race = getRace();
  return useSyncExternalStore(race.subscribe, race.getSnapshot);
}
