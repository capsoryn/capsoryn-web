"use client";
import { useEffect, useRef, useState } from "react";
import type { CapsuleEvent } from "@/lib/api";
import type { CapsuleStage, Scene } from "@/lib/stage";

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
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<CapsuleStage | null>(null);
  const seen = useRef(-1);
  const [view, setView] = useState<"wait" | "live" | "none">("wait");
  const [play, setPlay] = useState<Scene | null>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let gone = false;
    let size: ResizeObserver | null = null;
    import("@/lib/stage")
      .then(({ CapsuleStage }) => {
        if (gone) return;
        stage.current = new CapsuleStage(canvas.current!, {
          still: matchMedia("(prefers-reduced-motion: reduce)").matches,
        });
        size = new ResizeObserver(() => stage.current?.resize());
        size.observe(canvas.current!);
        setView("live");
      })
      .catch(() => !gone && setView("none")); // no WebGL: the still picture stays
    const tab = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", tab);
    return () => {
      gone = true;
      size?.disconnect();
      document.removeEventListener("visibilitychange", tab);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  // play only what just happened, not the history that loads with the page
  useEffect(() => {
    let next: [Scene, number] | null = null;
    for (const e of events) {
      if (e.seq <= seen.current) continue;
      seen.current = e.seq;
      if (PLAYS[e.type] && Date.now() - Date.parse(e.ts.replace(/(\.\d{3})\d*Z$/, "$1Z")) < FRESH_MS) next = PLAYS[e.type];
    }
    if (next) setPlay(next[0]);
  }, [events]);
  useEffect(() => {
    if (!play) return;
    const ms = Object.values(PLAYS).find(([s]) => s === play)![1];
    const id = setTimeout(() => setPlay(null), ms);
    return () => clearTimeout(id);
  }, [play]);

  const scene: Scene = play ?? (state === "interrupted" ? "kill" : "run");
  useEffect(() => {
    if (view !== "live") return;
    if (scene !== "switch") stage.current?.setCap(cap);
    else stage.current?.setCap(cap + 2); // the swap ends on the next colour, which is the new model's
    stage.current?.set(scene, "panel");
  }, [scene, view, cap]);

  // keep drawing while something is going on; otherwise come to rest
  const busy = state === "running" || play !== null;
  useEffect(() => {
    const s = stage.current;
    if (view !== "live" || !s || !visible) return;
    s.start();
    const id = busy ? undefined : setTimeout(() => s.stop(), 5000);
    return () => {
      clearTimeout(id);
      s.stop();
    };
  }, [view, busy, visible, scene]);

  return (
    <div className="cap-view" data-state={view} data-scene={scene} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/capsule.webp" alt="" />
      <canvas ref={canvas} />
    </div>
  );
}
