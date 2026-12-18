import type { T } from "./i18n";
import { money, shortModel, type CapsuleEvent } from "./api";

export type Line = { title: string; detail?: string; code?: string; tone?: "milestone" | "good" | "bad" };

const clip = (s: string, n = 220) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Plain-language description of one log event. */
export function describe(e: CapsuleEvent, t: T): Line | null {
  const d = e.data;
  const model = (m: string) => t(shortModel(m));
  const step = (id: string) => t("step {n}", { n: Number(id.replace(/\D/g, "")) });
  switch (e.type) {
    case "capsule_created":
      return { title: t("Agent created"), detail: t("Model: {m}", { m: model(d.model) }), tone: "milestone" };
    case "run_started":
      return { title: t("Run started"), detail: t("{m} in the {s} sandbox", { m: model(d.model), s: d.sandbox }), tone: "milestone" };
    case "run_ended": {
      const tone = d.status === "completed" ? "good" : d.status === "failed" ? "bad" : "milestone";
      const title =
        d.status === "completed" ? t("Run finished") : d.status === "failed" ? t("Run failed") : t("Run stopped");
      return { title, detail: clip(t(d.reason || "")), tone };
    }
    case "model_call":
      return {
        title: t("{m} replied", { m: model(d.model) }),
        detail: t(d.cost_usd ? "{a} tokens in, {b} out, {usd}" : "{a} tokens in, {b} out", {
          a: d.input_tokens.toLocaleString(), b: d.output_tokens.toLocaleString(), usd: money(d.cost_usd ?? 0),
        }),
      };
    case "tool_call": {
      const a = d.arguments ?? {};
      if (d.name === "run_command") return { title: t("Ran a command"), detail: clip(String(a.command ?? "")) };
      if (d.name === "write_file") return { title: t("Wrote {p}", { p: String(a.path) }), code: typeof a.content === "string" ? a.content : undefined };
      if (d.name === "read_file") return { title: t("Read {p}", { p: String(a.path) }) };
      if (d.name === "list_files") return { title: t("Listed files") };
      if (d.name === "finish") return { title: t("Said it’s done"), detail: clip(String(a.summary ?? "")) };
      return { title: t("Called {n}", { n: d.name }) };
    }
    case "tool_result":
      return d.ok
        ? null
        : { title: t("Tool reported a problem"), detail: clip(d.output_preview ?? ""), tone: "bad" };
    case "acceptance":
      return d.passed
        ? { title: t("Success check passed"), detail: d.command, tone: "good" }
        : { title: t("Success check failed"), detail: t("{c} exited {n}", { c: d.command, n: d.exit_code }), tone: "bad" };
    case "checkpoint":
      return null; // shown on the strand
    case "restore":
      return { title: t("Moved back to {id}", { id: step(d.to_checkpoint) }), tone: "milestone" };
    case "recover":
      return {
        title: t("Recovered after an interrupted run"),
        detail: t("Rolled back to {id}; the unfinished step will run again.", { id: step(d.to_checkpoint) }),
        tone: "milestone",
      };
    case "model_switch":
      return { title: t("Handed over to {m}", { m: model(d.to) }), detail: t("Previously {m}", { m: model(d.from) }), tone: "milestone" };
    case "compact":
      return {
        title: t("Condensed older messages"),
        detail: t("{n} messages summarised to fit a {w}-token window", { n: d.compacted_messages, w: Number(d.max_input_tokens).toLocaleString() }),
      };
    case "fork":
      return d.branch
        ? { title: t("Branched {b} from {id}", { b: d.branch, id: step(d.from_checkpoint) }), detail: model(d.model), tone: "milestone" }
        : { title: t("Started as a branch from {id}", { id: step(d.from_checkpoint) }), tone: "milestone" };
    case "promote":
      return { title: t("Adopted the result of {b}", { b: d.branch }), tone: "good" };
    case "migrate":
      return { title: t("Moved to another machine"), tone: "milestone" };
    case "anchor":
      return { title: t("Published {id} on-chain", { id: step(d.checkpoint) }), detail: t("Block {n}", { n: d.block }), tone: "good" };
    case "error":
      return { title: t("Error"), detail: clip(d.message ?? ""), tone: "bad" };
    default:
      return { title: e.type };
  }
}
