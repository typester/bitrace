import { useSyncExternalStore } from "react";
import { getBoard, type Snapshot } from "./board";

export function useBoard(): Snapshot {
  const board = getBoard();
  return useSyncExternalStore(board.subscribe, board.getSnapshot);
}
