"use client";
import { useEffect, useRef, useState } from "react";
import type { CapsuleStage, Scene } from "@/lib/stage";

/** The machine, drawn while it is on screen and the tab is open. Without WebGL the still picture stays. */
export default function Machine({ scene, cap = 0, active, className = "" }: {
  scene: Scene; cap?: number; active: boolean; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<CapsuleStage | null>(null);
  const [view, setView] = useState<"wait" | "live" | "none">("wait");
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let gone = false;
    let size: ResizeObserver | null = null;
    import("@/lib/stage")
      .then(({ CapsuleStage }) => {
        if (gone) return;
        stage.current = new CapsuleStage(canvas.current!, { still: matchMedia("(prefers-reduced-motion: reduce)").matches });
        size = new ResizeObserver(() => stage.current?.resize());
        size.observe(canvas.current!);
        setView("live");
      })
      .catch(() => !gone && setView("none"));
    let onScreen = true;
    const pace = () => setVisible(onScreen && !document.hidden);
    const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; pace(); });
    seen.observe(box.current!);
    document.addEventListener("visibilitychange", pace);
    return () => {
      gone = true;
      size?.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", pace);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    if (view !== "live") return;
    stage.current?.setCap(scene === "switch" ? cap + 2 : cap); // a swap ends on the next colour, the new model's
    stage.current?.set(scene, "panel");
  }, [scene, view, cap]);

  // keep drawing while something is going on; otherwise come to rest
  useEffect(() => {
    const s = stage.current;
    if (view !== "live" || !s || !visible) return;
    s.start();
    const id = active ? undefined : setTimeout(() => s.stop(), 5000);
    return () => {
      clearTimeout(id);
      s.stop();
    };
  }, [view, active, visible, scene]);

  return (
    <div ref={box} className={`machine ${className}`} data-state={view} data-scene={scene} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/capsule.webp" alt="" />
      <canvas ref={canvas} />
    </div>
  );
}
