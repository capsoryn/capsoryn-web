import { money, shortModel, type CapsuleEvent } from "./api";

export type Line = { title: string; detail?: string; code?: string; tone?: "milestone" | "good" | "bad" };

const clip = (s: string, n = 220) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Plain-language description of one log event. */
export function describe(e: CapsuleEvent): Line | null {
  const d = e.data;
  switch (e.type) {
    case "capsule_created":
      return { title: "Agent created", detail: `Model: ${shortModel(d.model)}`, tone: "milestone" };
    case "run_started":
      return { title: "Run started", detail: `${shortModel(d.model)} in the ${d.sandbox} sandbox`, tone: "milestone" };
    case "run_ended": {
      const tone = d.status === "completed" ? "good" : d.status === "failed" ? "bad" : "milestone";
      const title =
        d.status === "completed" ? "Run finished" : d.status === "failed" ? "Run failed" : "Run stopped";
      return { title, detail: clip(d.reason || ""), tone };
    }
    case "model_call":
      return {
        title: `${shortModel(d.model)} replied`,
        detail: `${d.input_tokens.toLocaleString()} tokens in, ${d.output_tokens.toLocaleString()} out${
          d.cost_usd ? `, ${money(d.cost_usd)}` : ""
        }`,
      };
    case "tool_call": {
      const a = d.arguments ?? {};
      if (d.name === "run_command") return { title: "Ran a command", detail: clip(String(a.command ?? "")) };
      if (d.name === "write_file") return { title: `Wrote ${a.path}`, code: typeof a.content === "string" ? a.content : undefined };
      if (d.name === "read_file") return { title: `Read ${a.path}` };
      if (d.name === "list_files") return { title: "Listed files" };
      if (d.name === "finish") return { title: "Said it’s done", detail: clip(String(a.summary ?? "")) };
      return { title: `Called ${d.name}` };
    }
    case "tool_result":
      return d.ok
        ? null
        : { title: "Tool reported a problem", detail: clip(d.output_preview ?? ""), tone: "bad" };
    case "acceptance":
      return d.passed
        ? { title: "Success check passed", detail: d.command, tone: "good" }
        : { title: "Success check failed", detail: `${d.command} exited ${d.exit_code}`, tone: "bad" };
    case "checkpoint":
      return null; // shown on the strand
    case "restore":
      return { title: `Moved back to ${d.to_checkpoint}`, tone: "milestone" };
    case "recover":
      return {
        title: `Recovered after an interrupted run`,
        detail: `Rolled back to ${d.to_checkpoint}; the unfinished step will run again.`,
        tone: "milestone",
      };
    case "model_switch":
      return { title: `Handed over to ${shortModel(d.to)}`, detail: `Previously ${shortModel(d.from)}`, tone: "milestone" };
    case "compact":
      return {
        title: "Condensed older messages",
        detail: `${d.compacted_messages} messages summarised to fit a ${Number(d.max_input_tokens).toLocaleString()}-token window`,
      };
    case "fork":
      return d.branch
        ? { title: `Branched ${d.branch} from ${d.from_checkpoint}`, detail: shortModel(d.model), tone: "milestone" }
        : { title: `Started as a branch from ${d.from_checkpoint}`, tone: "milestone" };
    case "promote":
      return { title: `Adopted the result of ${d.branch}`, tone: "good" };
    case "migrate":
      return { title: "Moved to another machine", tone: "milestone" };
    case "anchor":
      return { title: `Published ${d.checkpoint} on-chain`, detail: `Block ${d.block}`, tone: "good" };
    case "error":
      return { title: "Error", detail: clip(d.message ?? ""), tone: "bad" };
    default:
      return { title: e.type };
  }
}
