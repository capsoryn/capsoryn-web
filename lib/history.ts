import { shortModel, type CapsuleEvent, type Checkpoint } from "./api";

/** Models in the order this agent used them. The order decides each model's colour everywhere. */
export function modelOrder(events: CapsuleEvent[]): string[] {
  const out: string[] = [];
  const add = (m: unknown) => typeof m === "string" && !out.includes(m) && out.push(m);
  for (const e of events) {
    if (e.type === "capsule_created" || e.type === "run_started" || e.type === "model_call") add(e.data.model);
    if (e.type === "model_switch") add(e.data.to);
  }
  return out;
}

/** The model in charge after the latest event. */
export const currentModel = (events: CapsuleEvent[]): string | undefined =>
  events.reduce<string | undefined>(
    (m, e) => (e.type === "model_switch" ? e.data.to : e.type === "capsule_created" || e.type === "run_started" ? e.data.model : m),
    undefined,
  );

export type Mark = { seq: number; kind: "switch" | "crash" | "move" | "pass" | "fail"; label: string; model?: string };

/** What happened between checkpoints, keyed by the checkpoint it followed. */
export function marks(events: CapsuleEvent[], checkpoints: Checkpoint[]): Map<string, Mark[]> {
  const known = new Set(checkpoints.map((c) => c.id));
  const out = new Map<string, Mark[]>();
  let after: string | null = null;
  for (const e of events) {
    if (e.type === "checkpoint" && known.has(e.data.id)) after = e.data.id;
    if (!after) continue;
    const here: Mark[] = out.get(after) ?? [];
    const add = (kind: Mark["kind"], label: string, model?: string) => {
      here.push({ seq: e.seq, kind, label, model });
      out.set(after!, here);
    };
    if (e.type === "model_switch") add("switch", shortModel(e.data.to), e.data.to);
    else if (e.type === "recover") add("crash", "Crashed, recovered");
    else if (e.type === "migrate") add("move", "Moved machine");
    else if (e.type === "promote") add("pass", "Adopted a branch");
    else if (e.type === "acceptance") add(e.data.passed ? "pass" : "fail", e.data.passed ? "Check passed" : "Check failed");
    else if (e.type === "run_ended" && e.data.status === "failed" && here[here.length - 1]?.label !== "Check failed")
      add("fail", "Run failed");
  }
  return out;
}

export const anchored = (events: CapsuleEvent[]) =>
  new Set(events.filter((e) => e.type === "anchor").map((e) => e.data.checkpoint as string));
