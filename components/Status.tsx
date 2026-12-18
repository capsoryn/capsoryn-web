"use client";
import type { CapsuleSummary } from "@/lib/api";
import { useT } from "@/lib/i18n";

const LABEL: Record<string, string> = {
  created: "Not started",
  running: "Running",
  paused: "Paused",
  completed: "Done",
  failed: "Failed",
  interrupted: "Interrupted",
  waiting: "Waiting",
};

export function stateOf(c: Pick<CapsuleSummary, "status" | "running" | "waiting">) {
  if (c.waiting) return "waiting";
  // the capsule says it is running but no process holds it: the run was killed or crashed
  return c.running ? "running" : c.status === "running" ? "interrupted" : c.status;
}

export function Dot({ c }: { c: Pick<CapsuleSummary, "status" | "running" | "waiting"> }) {
  return <span className={`dot ${stateOf(c)}`} aria-hidden />;
}

export function Pill({ c }: { c: Pick<CapsuleSummary, "status" | "running" | "waiting"> }) {
  const t = useT();
  const s = stateOf(c);
  return <span className={`pill ${s}`}>{t(LABEL[s] ?? s)}</span>;
}
