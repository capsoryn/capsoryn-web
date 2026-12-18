"use client";
import { useEffect, useRef, useState } from "react";
import type { CapsuleEvent } from "@/lib/api";
import type { Scene } from "@/lib/stage";
import Machine from "./Machine";

// what the capsule plays when something happens to the agent, and for how long
const PLAYS: Record<string, [Scene, number]> = {
  model_switch: ["switch", 3200],
  recover: ["kill", 1600],
  migrate: ["move", 3400],
  fork: ["fork", 5000],
  anchor: ["prove", 5000],
};
const FRESH_MS = 8000;

/**
 * The agent as a machine: its blocks are the saved work, the light in its core is the model. It works while the
 * agent runs, goes dark and comes apart when a run is interrupted, and closes again when the agent is back.
 */
export default function CapsuleView({ events, state, cap }: { events: CapsuleEvent[]; state: string; cap: number }) {
  const seen = useRef(-1);
  const [play, setPlay] = useState<Scene | null>(null);

  // play only what just happened, not the history that loads with the page
  useEffect(() => {
    let next: Scene | null = null;
    for (const e of events) {
      if (e.seq <= seen.current) continue;
      seen.current = e.seq;
      if (PLAYS[e.type] && Date.now() - Date.parse(e.ts.replace(/(\.\d{3})\d*Z$/, "$1Z")) < FRESH_MS) next = PLAYS[e.type][0];
    }
    if (next) setPlay(next);
  }, [events]);
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => setPlay(null), Object.values(PLAYS).find(([s]) => s === play)![1]);
    return () => clearTimeout(id);
  }, [play]);

  return <Machine scene={play ?? (state === "interrupted" ? "kill" : "run")} cap={cap} active={state === "running" || play !== null} />;
}
