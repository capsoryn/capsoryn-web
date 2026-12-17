import type { CapsuleSummary } from "@/lib/api";

const LABEL: Record<string, string> = {
  created: "Not started",
  running: "Running",
  paused: "Paused",
  completed: "Done",
  failed: "Failed",
};

export function stateOf(c: Pick<CapsuleSummary, "status" | "running">) {
  return c.running ? "running" : c.status;
}

export function Dot({ c }: { c: Pick<CapsuleSummary, "status" | "running"> }) {
  return <span className={`dot ${stateOf(c)}`} aria-hidden />;
}

export function Pill({ c }: { c: Pick<CapsuleSummary, "status" | "running"> }) {
  const s = stateOf(c);
  return <span className={`pill ${s}`}>{LABEL[s] ?? s}</span>;
}
