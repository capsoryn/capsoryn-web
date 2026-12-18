import type { CapsuleSummary } from "@/lib/api";

const LABEL: Record<string, string> = {
  created: "Not started",
  running: "Running",
  paused: "Paused",
  completed: "Done",
  failed: "Failed",
  interrupted: "Interrupted",
};

export function stateOf(c: Pick<CapsuleSummary, "status" | "running">) {
  // the capsule says it is running but no process holds it: the run was killed or crashed
  return c.running ? "running" : c.status === "running" ? "interrupted" : c.status;
}

export function Dot({ c }: { c: Pick<CapsuleSummary, "status" | "running"> }) {
  return <span className={`dot ${stateOf(c)}`} aria-hidden />;
}

export function Pill({ c }: { c: Pick<CapsuleSummary, "status" | "running"> }) {
  const s = stateOf(c);
  return <span className={`pill ${s}`}>{LABEL[s] ?? s}</span>;
}
